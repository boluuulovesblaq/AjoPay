import { ScreenPlaceholder } from './ScreenPlaceholder'

export default function GuestReceiptPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <ScreenPlaceholder
        title="Your receipt"
        purpose="Private status page for a guest contribution: awaiting confirmation, confirmed or rejected."
        requirements={['FR-21']}
        calls={['get_guest_receipt']}
      />
    </div>
  )
}
