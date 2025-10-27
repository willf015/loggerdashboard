#!/bin/bash

# =====================================================================
# TIDE Auth Database Backup Script
# =====================================================================
# Usage: ./backup.sh [backup_dir] [retention_days]
# Example: ./backup.sh /backups 30

set -euo pipefail

# Configuration
BACKUP_DIR="${1:-.}"
RETENTION_DAYS="${2:-30}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="${BACKUP_DIR}/auth_db_${TIMESTAMP}.sql"

# Container and database config
CONTAINER_NAME="${CONTAINER_NAME:-tide-auth-db}"
DB_NAME="${POSTGRES_DB:-auth_db}"
DB_USER="${POSTGRES_USER:-auth_user}"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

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

check_container() {
    if ! docker ps | grep -q "$CONTAINER_NAME"; then
        log_error "Container '$CONTAINER_NAME' is not running"
        exit 1
    fi
    log_info "Container '$CONTAINER_NAME' is running"
}

create_backup() {
    log_info "Starting backup..."
    
    # Create backup directory if it doesn't exist
    mkdir -p "$BACKUP_DIR"
    
    # Create backup
    if docker exec "$CONTAINER_NAME" pg_dump \
        -U "$DB_USER" \
        -d "$DB_NAME" \
        --no-password \
        --no-owner \
        --no-privileges \
        > "$BACKUP_FILE"; then
        
        # Compress backup
        gzip "$BACKUP_FILE"
        BACKUP_FILE="${BACKUP_FILE}.gz"
        
        # Get file size
        SIZE=$(du -h "$BACKUP_FILE" | cut -f1)
        log_info "Backup created successfully: $BACKUP_FILE ($SIZE)"
        
    else
        log_error "Backup failed!"
        rm -f "$BACKUP_FILE"
        exit 1
    fi
}

cleanup_old_backups() {
    log_info "Cleaning up backups older than $RETENTION_DAYS days..."
    
    # Find and delete old backups
    find "$BACKUP_DIR" -name "auth_db_*.sql.gz" -type f -mtime +$RETENTION_DAYS | while read -r file; do
        SIZE=$(du -h "$file" | cut -f1)
        log_info "Removing old backup: $(basename "$file") ($SIZE)"
        rm -f "$file"
    done
    
    log_info "Cleanup complete"
}

verify_backup() {
    log_info "Verifying backup integrity..."
    
    if gunzip -t "$BACKUP_FILE" > /dev/null 2>&1; then
        log_info "Backup verification passed"
    else
        log_error "Backup verification failed - file may be corrupted"
        exit 1
    fi
}

show_status() {
    log_info "Backup Status:"
    echo ""
    echo "Backup Directory: $BACKUP_DIR"
    echo "Retention Days: $RETENTION_DAYS"
    echo ""
    echo "Recent backups:"
    ls -lhS "$BACKUP_DIR"/auth_db_*.sql.gz 2>/dev/null | tail -5 || echo "No backups found"
    echo ""
    echo "Total backup size:"
    du -sh "$BACKUP_DIR" 2>/dev/null || echo "N/A"
}

# Main execution
main() {
    log_info "TIDE Auth Database Backup"
    log_info "=========================="
    
    check_container
    create_backup
    verify_backup
    cleanup_old_backups
    show_status
    
    log_info "Backup completed successfully!"
}

# Run main function
main "$@"
