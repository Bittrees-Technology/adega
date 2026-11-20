import {useLayoutEffect} from 'react';
import {absolute, discoveryHead} from '../shared/discovery-head.mjs';

const owned = 'title, link[rel="canonical"], meta[name="description"], meta[name="robots"], ' +
  'link[rel="alternate"][hreflang], link[rel="preload"][href^="/douro-valley"], ' +
  'meta[property^="og:"], meta[name^="twitter:"], script[type="application/ld+json"]';

export function useDiscoveryHead(metadata, pendingPath) {
  const entries = JSON.stringify(discoveryHead(metadata));
  useLayoutEffect(() => {
    const canonical = document.head.querySelector('link[rel="canonical"]')?.href;
    if (pendingPath && canonical === absolute(pendingPath)) return;
    const fragment = document.createDocumentFragment();
    for (const [tag, attributes, content] of JSON.parse(entries)) {
      const node = document.createElement(tag);
      for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
      if (content !== undefined) node.textContent = content;
      fragment.append(node);
    }
    document.head.querySelectorAll(owned).forEach(node => node.remove());
    document.head.append(fragment);
  }, [entries, pendingPath]);
}

export function DiscoveryHead({metadata}) {
  useDiscoveryHead(metadata);
  return null;
}
