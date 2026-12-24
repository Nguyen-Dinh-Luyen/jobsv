import { useState } from 'react';

interface CompanyLogoProps {
  /** URL ảnh (logo_url từ backend), emoji, hoặc rỗng */
  logo?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZES = {
  sm: 'h-10 w-10 text-lg rounded-md',
  md: 'h-12 w-12 text-2xl rounded-md',
  lg: 'h-16 w-16 text-3xl rounded-md',
};

// Màu nền chữ cái đầu: chọn theo tên công ty để mỗi công ty luôn có cùng một màu
const FALLBACK_TONES = [
  'bg-primary-50 text-primary-700',
  'bg-emerald-50 text-emerald-700',
  'bg-amber-50 text-amber-700',
  'bg-rose-50 text-rose-700',
  'bg-violet-50 text-violet-700',
  'bg-cyan-50 text-cyan-700',
];

function toneFor(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FALLBACK_TONES[h % FALLBACK_TONES.length];
}

function isImageUrl(v?: string) {
  return !!v && /^(https?:\/\/|\/|data:image\/)/.test(v);
}

/** Logo công ty: ưu tiên ảnh, nếu không có thì emoji, cuối cùng là chữ cái đầu tên công ty */
export default function CompanyLogo({ logo, name, size = 'md', className = '' }: CompanyLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const base = `flex shrink-0 items-center justify-center overflow-hidden border border-slate-200 bg-white ${SIZES[size]} ${className}`;

  if (isImageUrl(logo) && !imgFailed) {
    return (
      <div className={base}>
        <img src={logo} alt={name} className="h-full w-full object-contain p-1" loading="lazy" onError={() => setImgFailed(true)} />
      </div>
    );
  }

  // Logo là emoji (chuỗi ngắn)
  const isEmoji = !!logo && !isImageUrl(logo) && logo.length <= 8;
  return (
    <div className={`${base} ${isEmoji ? '' : `font-bold ${toneFor(name)}`}`}>
      {isEmoji ? logo : (name.trim()[0] ?? '?').toUpperCase()}
    </div>
  );
}
