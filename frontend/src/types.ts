export interface TicketTier {
  id: string;
  name: string;
  priceUsd: number;
  totalQuantity: number;
  availableQuantity: number;
  updatedAt: string;
}

export interface Booking {
  id: string;
  userId: string;
  userName: string;
  tierId: string;
  tier?: TicketTier;
  quantity: number;
  totalPriceUsd: number;
  status: string;
  idempotencyKey: string;
  createdAt: string;
}

export interface MockUser {
  id: string;
  name: string;
  region: string;
}



export const GLOBAL_MOCK_USERS: MockUser[] = [
  // Nepal
  { id: 'usr-np-01', name: 'Biplov Sharma', region: 'Bhadrapur, Nepal' },
  { id: 'usr-np-02', name: 'Sita Karki', region: 'Kathmandu, Nepal' },
  { id: 'usr-np-03', name: 'Rohan Adhikari', region: 'Bhaktapur, Nepal' },
  { id: 'usr-np-04', name: 'Anisha Thapa', region: 'Pokhara, Nepal' },
  { id: 'usr-np-05', name: 'Suman Gurung', region: 'Chitwan, Nepal' },

  // International
  { id: 'usr-usa-06', name: 'Alex Rivera', region: 'New York, USA' },
  { id: 'usr-uk-07', name: 'Priya Patel', region: 'London, UK' },
  { id: 'usr-jp-08', name: 'Kenji Sato', region: 'Tokyo, Japan' },
];

