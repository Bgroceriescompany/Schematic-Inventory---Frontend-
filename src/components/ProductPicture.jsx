import React, { useRef, useState } from 'react';
import { Package, X } from 'lucide-react';
import './ProductPicture.css';

// Use saved product images only; a missing or broken image remains a neutral placeholder.
export default function ProductPicture({ src, name = 'Product', large = false }) {
  const [failedSource, setFailedSource] = useState(null);
  const dialog = useRef(null);
  const valid = typeof src === 'string' && src.trim() && failedSource !== src;
  return <>
    {valid ? <button type="button" className={`product-picture ${large ? 'large' : ''}`} aria-label={`View picture of ${name}`} onClick={e => { e.stopPropagation(); dialog.current?.showModal(); }}>
      <img src={src} alt={name} loading="lazy" onError={() => setFailedSource(src)} />
    </button> : <span className={`product-picture placeholder ${large ? 'large' : ''}`} role="img" aria-label={`No picture available for ${name}`}><Package size={large ? 34 : 20} /></span>}
    <dialog ref={dialog} className="product-picture-dialog" aria-label={`Picture of ${name}`} onClick={e => { e.stopPropagation(); if (e.target === dialog.current) dialog.current.close(); }}>
      <div className="product-picture-dialog-heading"><strong>{name}</strong><button type="button" aria-label="Close picture" onClick={() => dialog.current.close()}><X size={22}/></button></div>
      {valid && <img src={src} alt={name} />}
    </dialog>
  </>;
}
