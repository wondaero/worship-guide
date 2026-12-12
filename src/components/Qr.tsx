import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function Qr({ url, size = 120, dark = '#000000', light = '#ffffff' }: { url: string; size?: number; dark?: string; light?: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    QRCode.toDataURL(url, { margin: 1, width: size * 2, color: { dark, light }, errorCorrectionLevel: 'M' })
      .then(setSrc)
      .catch(() => setSrc(''));
  }, [url, size, dark, light]);
  return src ? <img className="qr" src={src} width={size} height={size} alt={`QR 코드: ${url}`} /> : null;
}
