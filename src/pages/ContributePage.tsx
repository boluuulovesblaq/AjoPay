import { useParams } from 'react-router-dom'
import { formatInviteCode, normaliseInviteCode } from '../lib/inviteCode'
import { ScreenPlaceholder } from './ScreenPlaceholder'

export default function ContributePage() {
  const code = normaliseInviteCode(useParams().code)
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <ScreenPlaceholder
        title="Contribute"
        purpose="One-time payment without an account: name, phone, amount and transfer screenshot (captcha protected)."
        requirements={['FR-13', 'FR-19', 'FR-20']}
        calls={['preview_invite', 'edge function: guest-contribute']}
      >
        <p className="text-sm">
          Code:{' '}
          {code ? <span className="amount font-mono font-semibold">{formatInviteCode(code)}</span> : <span className="text-danger">not a valid code</span>}
        </p>
      </ScreenPlaceholder>
    </div>
  )
}
