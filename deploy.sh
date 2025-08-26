#!/bin/bash

# Automated Deployment Script for TIDE Dashboard with OAuth Server
# Supports multiple cloud platforms: Netlify, Vercel, Railway

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
NC='\033[0m' # No Color

# Configuration
OAUTH_SERVER_DIR="oauth-server"
BUILD_DIR="dist"
BACKUP_DIR="deployment-backup-$(date +%Y%m%d-%H%M%S)"

# Functions
log_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

log_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

log_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

log_error() {
    echo -e "${RED}❌ $1${NC}"
}

log_step() {
    echo -e "${PURPLE}🚀 $1${NC}"
}

# Check dependencies
check_dependencies() {
    log_step "Checking dependencies..."
    
    # Check Node.js
    if ! command -v node &> /dev/null; then
        log_error "Node.js is required but not installed."
        exit 1
    fi
    
    # Check npm
    if ! command -v npm &> /dev/null; then
        log_error "npm is required but not installed."
        exit 1
    fi
    
    log_success "Dependencies check passed"
}

# Backup current configuration
backup_config() {
    log_step "Creating configuration backup..."
    
    mkdir -p "$BACKUP_DIR"
    
    # Backup environment files
    if [ -f ".env" ]; then
        cp .env "$BACKUP_DIR/main-app.env"
        log_info "Backed up main app .env"
    fi
    
    if [ -f "$OAUTH_SERVER_DIR/.env" ]; then
        cp "$OAUTH_SERVER_DIR/.env" "$BACKUP_DIR/oauth-server.env"
        log_info "Backed up OAuth server .env"
    fi
    
    # Backup configuration files
    if [ -f "netlify.toml" ]; then
        cp netlify.toml "$BACKUP_DIR/"
        log_info "Backed up netlify.toml"
    fi
    
    if [ -f "vercel.json" ]; then
        cp vercel.json "$BACKUP_DIR/"
        log_info "Backed up vercel.json"
    fi
    
    log_success "Configuration backed up to $BACKUP_DIR"
}

# Environment setup
setup_environment() {
    local env_type="$1"
    log_step "Setting up $env_type environment..."
    
    case $env_type in
        "production")
            # Copy production environment for OAuth server
            if [ -f "$OAUTH_SERVER_DIR/.env.production" ]; then
                cp "$OAUTH_SERVER_DIR/.env.production" "$OAUTH_SERVER_DIR/.env"
                log_info "Applied production OAuth server configuration"
            else
                log_warning "No production OAuth server configuration found"
            fi
            ;;
        "staging")
            # Copy staging environment for OAuth server
            if [ -f "$OAUTH_SERVER_DIR/.env.staging" ]; then
                cp "$OAUTH_SERVER_DIR/.env.staging" "$OAUTH_SERVER_DIR/.env"
                log_info "Applied staging OAuth server configuration"
            else
                log_warning "No staging OAuth server configuration found"
            fi
            ;;
        "development")
            # Copy local environment for OAuth server
            if [ -f "$OAUTH_SERVER_DIR/.env.local" ]; then
                cp "$OAUTH_SERVER_DIR/.env.local" "$OAUTH_SERVER_DIR/.env"
                log_info "Applied development OAuth server configuration"
            else
                log_warning "No development OAuth server configuration found"
            fi
            ;;
    esac
}

# Build applications
build_applications() {
    log_step "Building applications..."
    
    # Install dependencies for main app
    log_info "Installing main application dependencies..."
    npm ci
    
    # Install dependencies for OAuth server
    log_info "Installing OAuth server dependencies..."
    cd "$OAUTH_SERVER_DIR"
    npm ci
    cd ..
    
    # Build main application
    log_info "Building main application..."
    npm run build
    
    # Verify build output
    if [ ! -d "$BUILD_DIR" ]; then
        log_error "Build failed - no dist directory found"
        exit 1
    fi
    
    log_success "Applications built successfully"
}

# Validate configuration
validate_config() {
    log_step "Validating configuration..."
    
    # Check required environment variables
    local errors=0
    
    # Check OAuth server configuration
    if [ ! -f "$OAUTH_SERVER_DIR/.env" ]; then
        log_error "OAuth server .env file missing"
        ((errors++))
    else
        # Check for required variables
        if ! grep -q "JWT_SECRET" "$OAUTH_SERVER_DIR/.env"; then
            log_error "JWT_SECRET not set in OAuth server configuration"
            ((errors++))
        fi
        
        if ! grep -q "DEFAULT_CLIENT_ID" "$OAUTH_SERVER_DIR/.env"; then
            log_error "DEFAULT_CLIENT_ID not set in OAuth server configuration"
            ((errors++))
        fi
    fi
    
    # Check main app configuration
    if [ ! -f ".env" ]; then
        log_warning "Main app .env file missing (may use defaults)"
    fi
    
    if [ $errors -gt 0 ]; then
        log_error "Configuration validation failed with $errors errors"
        exit 1
    fi
    
    log_success "Configuration validation passed"
}

# Deploy to Netlify
deploy_netlify() {
    log_step "Deploying to Netlify..."
    
    # Check if Netlify CLI is installed
    if ! command -v netlify &> /dev/null; then
        log_info "Installing Netlify CLI..."
        npm install -g netlify-cli
    fi
    
    # Deploy
    log_info "Deploying to Netlify..."
    netlify deploy --prod --dir=dist/spa
    
    log_success "Deployed to Netlify successfully!"
    log_info "Don't forget to set environment variables in Netlify dashboard"
}

# Deploy to Vercel
deploy_vercel() {
    log_step "Deploying to Vercel..."
    
    # Check if Vercel CLI is installed
    if ! command -v vercel &> /dev/null; then
        log_info "Installing Vercel CLI..."
        npm install -g vercel
    fi
    
    # Deploy
    log_info "Deploying to Vercel..."
    vercel --prod
    
    log_success "Deployed to Vercel successfully!"
    log_info "Don't forget to set environment variables in Vercel dashboard"
}

# Deploy to Railway
deploy_railway() {
    log_step "Deploying to Railway..."
    
    # Check if Railway CLI is installed
    if ! command -v railway &> /dev/null; then
        log_info "Installing Railway CLI..."
        npm install -g @railway/cli
    fi
    
    # Deploy
    log_info "Deploying to Railway..."
    railway up
    
    log_success "Deployed to Railway successfully!"
    log_info "Don't forget to set environment variables in Railway dashboard"
}

# Print deployment summary
print_summary() {
    local platform="$1"
    local env_type="$2"
    
    echo ""
    echo "======================================"
    log_success "Deployment Summary"
    echo "======================================"
    echo -e "${BLUE}Platform:${NC} $platform"
    echo -e "${BLUE}Environment:${NC} $env_type"
    echo -e "${BLUE}Backup Location:${NC} $BACKUP_DIR"
    echo ""
    echo -e "${YELLOW}📋 Post-Deployment Checklist:${NC}"
    echo "   □ Set environment variables in $platform dashboard"
    echo "   □ Update OAuth token endpoints in main app"
    echo "   □ Test OAuth login flow"
    echo "   □ Verify health endpoints"
    echo "   □ Set up monitoring/alerts"
    echo ""
    echo -e "${BLUE}🔗 Useful Links:${NC}"
    echo "   • OAuth Setup Guide: OAUTH_SETUP_GUIDE.md"
    echo "   • Deployment Guide: oauth-server/DEPLOYMENT.md"
    echo "   • Manual Testing: MANUAL_TESTING_GUIDE.md"
    echo ""
}

# Main deployment function
main() {
    echo ""
    echo "🔐 TIDE Dashboard with OAuth Server Deployment"
    echo "=============================================="
    echo ""
    
    # Parse command line arguments
    local platform="${1:-netlify}"
    local env_type="${2:-production}"
    
    # Validate arguments
    case $platform in
        "netlify"|"vercel"|"railway")
            ;;
        *)
            log_error "Unsupported platform: $platform"
            echo "Supported platforms: netlify, vercel, railway"
            exit 1
            ;;
    esac
    
    case $env_type in
        "development"|"staging"|"production")
            ;;
        *)
            log_error "Unsupported environment: $env_type"
            echo "Supported environments: development, staging, production"
            exit 1
            ;;
    esac
    
    log_info "Deploying to $platform ($env_type environment)"
    echo ""
    
    # Deployment steps
    check_dependencies
    backup_config
    setup_environment "$env_type"
    validate_config
    build_applications
    
    # Platform-specific deployment
    case $platform in
        "netlify")
            deploy_netlify
            ;;
        "vercel")
            deploy_vercel
            ;;
        "railway")
            deploy_railway
            ;;
    esac
    
    print_summary "$platform" "$env_type"
}

# Script usage
usage() {
    echo "Usage: $0 [platform] [environment]"
    echo ""
    echo "Platforms:"
    echo "  netlify   - Deploy to Netlify (default)"
    echo "  vercel    - Deploy to Vercel"
    echo "  railway   - Deploy to Railway"
    echo ""
    echo "Environments:"
    echo "  development - Development configuration"
    echo "  staging     - Staging configuration"
    echo "  production  - Production configuration (default)"
    echo ""
    echo "Examples:"
    echo "  $0 netlify production"
    echo "  $0 vercel staging"
    echo "  $0 railway development"
    echo ""
}

# Handle script arguments
if [ "$1" = "-h" ] || [ "$1" = "--help" ]; then
    usage
    exit 0
fi

# Run main function
main "$@"
