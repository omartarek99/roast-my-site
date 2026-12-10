"use client";

import { useState } from "react";
import { Copy, Download, MessageCircle, Share2 } from "lucide-react";

interface Labels {
  title: string;
  copyLink: string;
  copied: string;
  shareX: string;
  shareLinkedIn: string;
  shareWhatsApp: string;
  downloadCard: string;
}

export function ShareBar({ url, text, cardUrl, cardFilename, labels }: { url: string; text: string; cardUrl: string; cardFilename: string; labels: Labels }) {
  const [copied, setCopied] = useState(false);
  const enc = encodeURIComponent;
  const btn = "flex items-center gap-2 border border-line px-3 py-2 text-sm hover:border-amber hover:text-amber";

  return (
    <section aria-labelledby="share-title">
      <h2 id="share-title" className="text-xl font-bold">
        {labels.title}
      </h2>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          className={btn}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 2500);
            } catch {
              window.prompt(labels.copyLink, url);
            }
          }}
        >
          <Copy aria-hidden className="size-4" />
          {labels.copyLink}
        </button>
        <a className={btn} target="_blank" rel="noopener noreferrer" href={`https://x.com/intent/post?text=${enc(text)}&url=${enc(url)}`}>
          <Share2 aria-hidden className="size-4" />
          {labels.shareX}
        </a>
        <a className={btn} target="_blank" rel="noopener noreferrer" href={`https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}`}>
          <Share2 aria-hidden className="size-4" />
          {labels.shareLinkedIn}
        </a>
        <a className={btn} target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${enc(`${text} ${url}`)}`}>
          <MessageCircle aria-hidden className="size-4" />
          {labels.shareWhatsApp}
        </a>
        <a className={btn} href={cardUrl} download={cardFilename}>
          <Download aria-hidden className="size-4" />
          {labels.downloadCard}
        </a>
      </div>
      <p role="status" className="mt-2 h-6 text-sm text-green">
        {copied ? labels.copied : ""}
      </p>
    </section>
  );
}
