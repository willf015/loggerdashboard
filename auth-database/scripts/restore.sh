#!/bin/bash

# =====================================================================
# TIDE Auth Database Restore Script
# =====================================================================
# Usage: ./restore.sh <backup_file> [container_name]
# Example: ./restore.sh backups/auth_db_20240101_120000.sql.gz

set -euo pipefail

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
BACKUP_FILE="${1:-.}"
CONTAINER_NAME="${2:-tide-auth-db}"
DB_NAME="${POSTGRES_DB:-auth_db}"
DB_USER="${POSTGRES_USER:-auth_user}"

# Functions
log_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

log_prompt() {
    echo -e "${BLUE}[PROMPT]${NC} $1"
}

check_backup_file() {
    if [ ! -f "$BACKUP_FILE" ]; then
        log_error "Backup file not found: $BACKUP_FILE"
        exit 1
    fi
    log_info "Backup file found: $BACKUP_FILE"
}

check_container() {
    if ! docker ps | grep -q "$CONTAINER_NAME"; then
        log_error "Container '$CONTAINER_NAME' is not running"
        exit 1
    fi
    log_info "Container '$CONTAINER_NAME' is running"
}

confirm_restore() {
    echo ""
    log_warn "RESTORE WILL OVERWRITE EXISTING DATA!"
    echo ""
    echo "Backup file: $(basename "$BACKUP_FILE")"
    echo "Container: $CONTAINER_NAME"
    echo "Database: $DB_NAME"
    echo ""
    log_prompt "Type 'yes' to confirm restore: "
    read -r confirmation
    
    if [ "$confirmation" != "yes" ]; then
        log_warn "Restore cancelled by user"
        exit 0
    fi
}

create_pre_restore_backup() {
    log_warn "Creating safety backup before restore..."
    
    SAFETY_BACKUP="./auth_db_pre_restore_$(date +%Y%m%d_%H%M%S).sql.gz"
    
    if docker exec "$CONTAINER_NAME" pg_dump \
        -U "$DB_USER" \
        -d "$DB_NAME" \
        --no-password \
        --no-owner \
        --no-privileges \
        | gzip > "$SAFETY_BACKUP"; then
        
        SIZE=$(du -h "$SAFETY_BACKUP" | cut -f1)
        log_info "Safety backup created: $SAFETY_BACKUP ($SIZE)"
    else
        log_error "Failed to create safety backup"
        exit 1
    fi
}

restore_database() {
    log_info "Starting database restore..."
    
    # Prepare restore command based on file type
    if [[ "$BACKUP_FILE" == *.gz ]]; then
        RESTORE_CMD="gunzip -c '$BACKUP_FILE' | docker exec -i '$CONTAINER_NAME' psql -U '$DB_USER' -d '$DB_NAME'"
    else
        RESTORE_CMD="cat '$BACKUP_FILE' | docker exec -i '$CONTAINER_NAME' psql -U '$DB_USER' -d '$DB_NAME'"
    fi
    
    # Execute restore
    echo "Executing: $RESTORE_CMD"
    echo ""
    
    if eval "$RESTORE_CMD" > /dev/null 2>&1; then
        log_info "Restore completed successfully"
    else
        log_error "Restore failed!"
        log_error "Safety backup available at: $SAFETY_BACKUP"
        exit 1
    fi
}

verify_restore() {
    log_info "Verifying restore..."
    
    # Check if tables exist
    TABLE_COUNT=$(docker exec "$CONTAINER_NAME" psql -U "$DB_USER" -d "$DB_NAME" -t -c \
        "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public'")
    
    if [ "$TABLE_COUNT" -gt 0 ]; then
        log_info "Restore verification passed - Found $TABLE_COUNT tables"
        
        # Show table list
        echo ""
        echo "Restored tables:"
        docker exec "$CONTAINER_NAME" psql -U "$DB_USER" -d "$DB_NAME" -t -c \
            "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"
    else
        log_error "Restore verification failed - No tables found"
        exit 1
    fi
}

show_restore_summary() {
    log_info "Restore Summary:"
    echo ""
    echo "Source backup: $(basename "$BACKUP_FILE")"
    echo "Target container: $CONTAINER_NAME"
    echo "Target database: $DB_NAME"
    echo "Timestamp: $(date)"
    echo ""
    
    if [ -n "${SAFETY_BACKUP:-}" ]; then
        echo "Safety backup: $SAFETY_BACKUP"
    fi
}

main() {
    log_info "TIDE Auth Database Restore"
    log_info "=========================="
    echo ""
    
    check_backup_file
    check_container
    confirm_restore
    create_pre_restore_backup
    restore_database
    verify_restore
    show_restore_summary
    
    log_info "Restore completed successfully!"
    log_warn "Please verify that all data has been restored correctly"
}

# Run main function
main "$@"
