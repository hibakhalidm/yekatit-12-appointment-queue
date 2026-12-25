export type PaymentCustomer = {
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber?: string | null;
};

export type InitializePaymentInput = {
  amountCents: number;
  merchantReference: string;
  customer: PaymentCustomer;
  returnUrl: string;
  description: string;
};

export type InitializedPayment = {
  checkoutUrl: string;
  providerReference: string | null;
};

export interface PaymentProvider {
  readonly name: string;
  initializePayment(input: InitializePaymentInput): Promise<InitializedPayment>;
  verifyPayment(reference: string): Promise<unknown>;
}
