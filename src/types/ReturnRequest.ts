export interface ProgressStep {
  title: string;
  description: string;
  timestamp: string;
  completed: boolean;
}
export interface OrderDetails {
  orderId: string;
  retailer: string;
  productName?: string;
  amount?: number;
  customerEmail?: string;
  purchaseDate?: string;
  orderUrl?: string;
}
export type ReturnStatus =
  'pending' | 'processing' | 'completed' | 'failed' | 'action_required';
export interface ReturnRequest extends OrderDetails {
  id: string;
  status: ReturnStatus;
  mode: 'live' | 'demo';
  instruction: string;
  createdAt: string;
  updatedAt: string;
  progressSteps: ProgressStep[];
  confirmedAt?: string;
  confirmationNumber?: string;
  shippingLabelUrl?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  carrier?: string;
  pickupScheduled?: string;
  pickupConfirmation?: string;
  shipmentStatus?: string;
  returnInstructions?: string;
  errorMessage?: string;
  actionRequired?: string;
}
export interface ReturnInitiationRequest {
  orderDetails: OrderDetails;
  instruction: string;
  mode?: 'live' | 'demo';
}
