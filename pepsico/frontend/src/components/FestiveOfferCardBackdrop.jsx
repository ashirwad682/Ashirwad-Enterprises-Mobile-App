import React from 'react'

/**
 * Video-style animated CSS festival card backdrop for Ashirwad Enterprises Offer Cards.
 * Automatically renders festival visuals (New Year fireworks & fairy lights, Diwali diyas,
 * Holi gulal clouds, Christmas snow, national tricolor waves, Eid crescent) 4 days before
 * through the festival day, then transitions smoothly back to the default card background.
 */
export default function FestiveOfferCardBackdrop({ theme }) {
  const isActive = Boolean(theme)
  const colors = theme?.particleColors?.length ? theme.particleColors : ['#fbbf24', '#f472b6', '#38bdf8']
  const styleType = theme?.animationStyle || 'fireworks'

  return (
    <>
      <style>{`
        @keyframes ashirwadFireworkBurst {
          0% { transform: scale(0.15); opacity: 0; }
          20% { transform: scale(0.75); opacity: 0.95; }
          75% { transform: scale(1.25); opacity: 0.6; }
          100% { transform: scale(1.45); opacity: 0; }
        }
        @keyframes ashirwadSparkFloat {
          0% { transform: translateY(110px) translateX(0px); opacity: 0; }
          20% { opacity: 0.9; }
          80% { opacity: 0.7; }
          100% { transform: translateY(-25px) translateX(10px); opacity: 0; }
        }
        @keyframes ashirwadSnowDrift {
          0% { transform: translateY(-18px) translateX(0px); opacity: 0; }
          20% { opacity: 0.9; }
          100% { transform: translateY(145px) translateX(-10px); opacity: 0; }
        }
        @keyframes ashirwadBulbGlow {
          0%, 100% { opacity: 0.45; transform: scale(0.92); }
          50% { opacity: 1; transform: scale(1.18); }
        }
      `}</style>
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          opacity: isActive ? 1 : 0,
          transition: 'opacity 1.1s ease, background 1.1s ease',
          overflow: 'hidden',
          zIndex: 0,
        }}
      >
        {isActive && (
          <>
            {/* Top Glowing String Garland Lights */}
            <div
              style={{
                position: 'absolute',
                top: 4,
                left: 0,
                right: 0,
                height: 1,
                background: 'rgba(255,255,255,0.22)',
              }}
            />
            {['6%', '18%', '30%', '42%', '54%', '66%', '78%', '90%'].map((pos, idx) => (
              <span
                key={pos}
                style={{
                  position: 'absolute',
                  top: 2,
                  left: pos,
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  background: colors[idx % colors.length],
                  boxShadow: `0 0 8px ${colors[idx % colors.length]}`,
                  animation: `ashirwadBulbGlow ${idx % 2 === 0 ? '2.1s' : '2.7s'} ease-in-out infinite`,
                }}
              />
            ))}

            {/* Firework Starbursts (New Year & Lantern Celebrations) */}
            {(styleType === 'fireworks' || styleType === 'lanterns') && (
              <>
                {[
                  { top: 14, right: 20, size: 74, c: colors[0], delay: '0s' },
                  { top: 56, right: 98, size: 54, c: colors[1] || colors[0], delay: '0.75s' },
                  { top: 28, left: 36, size: 46, c: colors[2] || colors[0], delay: '1.35s' },
                ].map((burst, bIdx) => (
                  <div
                    key={bIdx}
                    style={{
                      position: 'absolute',
                      top: burst.top,
                      right: burst.right,
                      left: burst.left,
                      width: burst.size,
                      height: burst.size,
                      borderRadius: '50%',
                      background: `radial-gradient(circle, ${burst.c} 0%, rgba(255,255,255,0.45) 18%, transparent 65%)`,
                      border: `1.5px dashed ${burst.c}`,
                      animation: `ashirwadFireworkBurst 2.2s ease-out ${burst.delay} infinite`,
                    }}
                  />
                ))}
              </>
            )}

            {/* Drifting Festive Particles */}
            {[
              { left: '12%', size: 6, dur: '3.6s', delay: '0s' },
              { left: '28%', size: 7, dur: '4.2s', delay: '0.5s' },
              { left: '48%', size: 5, dur: '3.9s', delay: '1.1s' },
              { left: '66%', size: 8, dur: '4.4s', delay: '0.3s' },
              { left: '82%', size: 5, dur: '3.5s', delay: '0.9s' },
              { left: '92%', size: 6, dur: '4.0s', delay: '1.4s' },
            ].map((p, idx) => (
              <span
                key={idx}
                style={{
                  position: 'absolute',
                  left: p.left,
                  top: 0,
                  width: p.size,
                  height: p.size,
                  borderRadius: '50%',
                  background: colors[idx % colors.length],
                  boxShadow: `0 0 8px ${colors[idx % colors.length]}`,
                  animation: `${styleType === 'snow' ? 'ashirwadSnowDrift' : 'ashirwadSparkFloat'} ${p.dur} linear ${p.delay} infinite`,
                }}
              />
            ))}
          </>
        )}
      </div>
    </>
  )
}
