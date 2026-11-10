import { ImageResponse } from 'next/og';

export const alt =
  'NirnoyMed — Prescription & Pharmacy Medicine Verifier for Bangladesh';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          backgroundColor: '#F6F8F7',
          backgroundImage:
            'radial-gradient(circle at 88% 18%, rgba(19, 56, 41, 0.12) 0%, transparent 55%)',
          color: '#111815',
          fontFamily: 'sans-serif',
        }}
      >
        {/* Top Row: Brand Logo + Pill Badge */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '9999px',
                border: '5px solid #133829',
                position: 'relative',
                display: 'flex',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  top: '-4px',
                  right: '-4px',
                  width: '14px',
                  height: '14px',
                  borderRadius: '9999px',
                  backgroundColor: '#133829',
                  border: '3px solid #F6F8F7',
                }}
              />
            </div>
            <div
              style={{
                display: 'flex',
                fontSize: '38px',
                letterSpacing: '-0.02em',
              }}
            >
              <span style={{ fontWeight: 700, color: '#111815' }}>Nirnoy</span>
              <span style={{ fontWeight: 400, color: '#133829' }}>Med</span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '10px 22px',
              borderRadius: '9999px',
              backgroundColor: '#FFFFFF',
              border: '1px solid #DCE6E0',
              color: '#133829',
              fontSize: '20px',
              fontWeight: 600,
            }}
          >
            21,480+ Bangladesh DGDA Medicines
          </div>
        </div>

        {/* Middle Headline */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '18px',
            maxWidth: '920px',
          }}
        >
          <div
            style={{
              fontSize: '74px',
              lineHeight: 1.06,
              fontWeight: 700,
              letterSpacing: '-0.03em',
              color: '#111815',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <span>Check before</span>
            <span style={{ color: '#133829' }}>you take.</span>
          </div>
          <div
            style={{
              fontSize: '28px',
              lineHeight: 1.4,
              color: '#53645C',
              maxWidth: '820px',
            }}
          >
            Verify dispensed pharmacy strips against prescriptions, compare
            official DGDA unit prices, and run clinical symptom check-ups.
          </div>
        </div>

        {/* Bottom Feature Pills */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          {[
            'Prescription vs. Strip Check',
            'Symptom & Lab Check-Up',
            'Generic Price Directory',
            'বাংলা ও English',
          ].map((label) => (
            <div
              key={label}
              style={{
                padding: '12px 22px',
                borderRadius: '9999px',
                backgroundColor: '#133829',
                color: '#FFFFFF',
                fontSize: '19px',
                fontWeight: 600,
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
