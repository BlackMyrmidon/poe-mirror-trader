export function PreviewGameBackdrop() {
  return (
    <div className="game-backdrop" aria-hidden="true">
      <div className="game-backdrop__vignette" />
      <div className="game-backdrop__hud">
        <div className="fake-orbs">
          <div className="fake-orb fake-orb--life" />
          <div className="fake-orb fake-orb--mana" />
          <div className="fake-flasks">
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
        </div>
        <div className="fake-bar">
          {Array.from({ length: 8 }).map((_, i) => (
            <span key={i} />
          ))}
        </div>
        <div className="fake-minimap">
          <div className="fake-minimap__terrain" />
          <span className="fake-minimap__pin" />
        </div>
        <div className="fake-chat">
          <div>#&lt;Conquerors of Wraeclast&gt; Welcome to Wraeclast, Exile.</div>
          <div className="fake-chat__whisper">
            @From PMT_Kayn_User: Hi, I would like to buy your Headhunter Heavy Belt listed for 280 divine…
          </div>
          <div>#&lt;Trade&gt; WTB Expert Sapphire Ring, paying well.</div>
        </div>
      </div>
    </div>
  );
}
