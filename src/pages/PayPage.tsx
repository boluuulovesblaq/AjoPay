import { ScreenPlaceholder } from './ScreenPlaceholder'

export default function PayPage() {
  return (
    <ScreenPlaceholder
      title="Pay"
      purpose="Account details with copy buttons, your reference code, receipt upload, then I've sent it."
      requirements={['FR-14', 'FR-15', 'FR-28']}
      calls={['get_payment_details', 'storage: receipts', 'claim_payment']}
    />
  )
}
