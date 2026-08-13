export type Role = 'ADMIN' | 'IMPORTER_EDITOR' | 'DEALER';

export interface AuthUserData {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  companyName?: string | null;
  nip?: string | null;
  phone?: string | null;
  createdAt?: string;
}

export type EquipmentFieldType = 'BOOLEAN' | 'ENUM' | 'MULTI' | 'TEXT';

export interface EquipmentField {
  id: string;
  groupId: string;
  code: string;
  name: string;
  type: EquipmentFieldType;
  options: string[];
  order: number;
  isActive: boolean;
}

export interface EquipmentGroup {
  id: string;
  code: string;
  name: string;
  order: number;
  isActive: boolean;
  fields: EquipmentField[];
}

export type AuctionStatus = 'DRAFT' | 'PREAUCTION' | 'SCHEDULED' | 'ACTIVE' | 'ENDED' | 'AWARDED' | 'CANCELLED';

/** Marka ze słownika pełniąca rolę grupy mailingowej. */
export interface MailingMake {
  id: string;
  name: string;
}
export type ListingStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type BidOutcome = 'LEADING' | 'OUTBID' | 'WON' | 'LOST' | 'PENDING';
