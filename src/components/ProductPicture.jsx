import React, { memo, useRef, useState } from 'react';
import { Package, X } from 'lucide-react';
import './ProductPicture.css';

// Use saved product images only; a missing or broken image remains a neutral placeholder.
function ProductPicture({ src, name = 'Product', large = false, preview = true, loading = 'lazy' }) {
  const [failedSource, setFailedSource] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const dialog = useRef(null);
  const valid = typeof src === 'string' && src.trim() && failedSource !== src;
  if (!preview) return <span className={`product-picture ${large ? 'large' : ''} ${valid ? '' : 'placeholder'}`}>
    {valid ? <img src={src} alt={name} loading={loading} decoding="async" onError={() => setFailedSource(src)} /> : <Package aria-label={`No picture available for ${name}`} size={large ? 34 : 20} />}
  </span>;
  return <>
    {valid ? <button type="button" className={`product-picture ${large ? 'large' : ''}`} aria-label={`View picture of ${name}`} onClick={e => { e.stopPropagation(); setPreviewOpen(true); dialog.current?.showModal(); }}>
      <img src={src} alt={name} loading={loading} decoding="async" onError={() => setFailedSource(src)} />
    </button> : <span className={`product-picture placeholder ${large ? 'large' : ''}`} role="img" aria-label={`No picture available for ${name}`}><Package size={large ? 34 : 20} /></span>}
    <dialog ref={dialog} className="product-picture-dialog" aria-label={`Picture of ${name}`} onClose={() => setPreviewOpen(false)} onClick={e => { e.stopPropagation(); if (e.target === dialog.current) dialog.current.close(); }}>
      <div className="product-picture-dialog-heading"><strong>{name}</strong><button type="button" aria-label="Close picture" onClick={() => dialog.current.close()}><X size={22}/></button></div>
      {previewOpen && valid && <img src={src} alt={name} decoding="async" />}
    </dialog>
  </>;
}

export default memo(ProductPicture);
