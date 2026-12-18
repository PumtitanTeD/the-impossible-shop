import { useEffect, useState } from 'react';

export function AccountAvatar({ name, url, large = false }: { name: string; url?: string | null; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  return <span className={`account-avatar${large ? ' account-avatar--large' : ''}`} aria-label={name} role="img">
    {url && !failed ? <img src={url} alt="" onError={() => setFailed(true)}/> : <span aria-hidden="true">{name.trim().charAt(0).toLocaleUpperCase() || 'C'}</span>}
  </span>;
}
