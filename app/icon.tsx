import { ImageResponse } from 'next/og';

export const size = {
  width: 512,
  height: 512,
};

export const contentType = 'image/png';

export default function Icon() {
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
          borderRadius: '112px',
          position: 'relative',
        }}
      >
        <div
          style={{
            width: '280px',
            height: '280px',
            borderRadius: '9999px',
            border: '34px solid #F6F8F7',
            position: 'relative',
            display: 'flex',
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: '96px',
            right: '96px',
            width: '76px',
            height: '76px',
            borderRadius: '9999px',
            background: '#DFF5E8',
            border: '14px solid #133829',
          }}
        />
      </div>
    ),
    {
      ...size,
    }
  );
}
