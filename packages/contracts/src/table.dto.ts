export type TableStatus =
  | 'AVAILABLE'
  | 'OCCUPIED'
  | 'RESERVED'
  | 'OUT_OF_SERVICE'
  | 'INACTIVE';

export type TableType =
  | 'STANDARD'
  | 'BOOTH'
  | 'HIGH_TOP'
  | 'OUTDOOR'
  | 'PRIVATE';

export type QrTokenStatus = 'ACTIVE' | 'REVOKED' | 'EXPIRED';

export interface TableQrTokenDto {
  id: string;
  rawToken: string;
  status: QrTokenStatus;
  rotatedAt: string | null;
  createdAt: string;
}

export interface OwnerTableDto {
  id: string;
  tenantId: string;
  locationId: string;
  locationName?: string;
  tableCode: string;
  label: string;
  section: string;
  tableType: TableType;
  capacity: number;
  minCapacity: number;
  status: TableStatus;
  notes: string | null;
  allowQrOrdering: boolean;
  activeSessionId: string | null;
  activeQrToken: TableQrTokenDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface TableSummaryMetricsDto {
  totalTables: number;
  availableCount: number;
  occupiedCount: number;
  reservedCount: number;
  outOfServiceCount: number;
  inactiveCount: number;
  totalSeats: number;
}

export interface OwnerTablesListResponseDto {
  tables: OwnerTableDto[];
  metrics: TableSummaryMetricsDto;
  sections: string[];
}

export interface CreateOwnerTableRequestDto {
  locationId?: string;
  tableCode: string;
  label: string;
  section?: string;
  tableType?: TableType;
  capacity: number;
  minCapacity?: number;
  status?: TableStatus;
  notes?: string | null;
  allowQrOrdering?: boolean;
}

export interface UpdateOwnerTableRequestDto {
  tableCode?: string;
  label?: string;
  section?: string;
  tableType?: TableType;
  capacity?: number;
  minCapacity?: number;
  status?: TableStatus;
  notes?: string | null;
  allowQrOrdering?: boolean;
}

export interface RotateTableQrResponseDto {
  tableId: string;
  newToken: TableQrTokenDto;
  revokedPreviousCount: number;
}
