import { ImageResponse } from 'next/og';

export const size = {
  width: 180,
  height: 180,
};

export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#133829',
          borderRadius: '40px',
          position: 'relative',
        }}
      >
        <div
          style={{
            width: '98px',
            height: '98px',
            borderRadius: '9999px',
            border: '12px solid #F6F8F7',
            display: 'flex',
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: '34px',
            right: '34px',
            width: '28px',
            height: '28px',
            borderRadius: '9999px',
            background: '#DFF5E8',
            border: '5px solid #133829',
          }}
        />
      </div>
    ),
    {
      ...size,
    }
  );
}
