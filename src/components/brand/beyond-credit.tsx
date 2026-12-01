export function BeyondCredit({ size = 'compact' }: { size?: 'compact' | 'large' }) {
 const large = size === 'large'

 return (
  <div className={`inline-flex min-w-0 items-center gap-2 text-left ${large ? 'gap-3' : ''}`}>
   <img
    src="/images/beyond-mark.png"
    alt=""
    className={`shrink-0 rounded bg-[#080a12] object-contain p-0.5 ${large ? 'h-[70px] w-[104px]' : 'h-7 w-[42px]'}`}
   />
   <span className="flex min-w-0 flex-col leading-tight">
    <small className={`text-[var(--text-muted)] ${large ? 'text-xs' : 'text-[10px]'}`}>Software by</small>
    <strong className={`text-[var(--text-primary)] ${large ? 'text-sm' : 'text-[11px]'} font-semibold`}>
     BEYOND Software Creation
    </strong>
   </span>
  </div>
 )
}
