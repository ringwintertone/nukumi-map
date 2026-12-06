interface Props {
  onStart: () => void
  locating: boolean
}

export function Landing({ onStart, locating }: Props) {
  return (
    <section className="landing">
      <div className="landing__mist" aria-hidden />
      <div className="landing__blob landing__blob--a" aria-hidden />
      <div className="landing__blob landing__blob--b" aria-hidden />
      <div className="landing__glow" aria-hidden />

      <div className="landing__content">
        <p className="landing__brand">ぬくみマップ</p>
        <h1 className="landing__headline">
          ミルク用のお湯と
          <br />
          授乳室を、すぐ近くに。
        </h1>
        <p className="landing__sub">
          お出かけ中のパパ・ママへ。いまいる場所から、給湯と授乳のスポットをやさしく案内します。
        </p>

        <button
          type="button"
          className="landing__cta"
          onClick={onStart}
          disabled={locating}
        >
          {locating ? '位置を確認しています…' : '近くを探す'}
        </button>

        <p className="landing__note">
          東京23区・横浜の公開データで動作します。位置情報が拒否された場合は東京駅周辺を表示します。
        </p>
      </div>
    </section>
  )
}
