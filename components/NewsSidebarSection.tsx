'use client';

import { useState } from 'react';
import NewsBriefing from './NewsBriefing';

function shortenTopic(topic: string) {
  const clean = topic.trim();
  if (!clean) return '';
  if (clean.length <= 30) return clean;
  return clean.slice(0, 30) + '…';
}

export default function NewsSidebarSection() {
  const [currentTopic, setCurrentTopic] = useState<string>('');

  const title = currentTopic
    ? `Easy news about ${shortenTopic(currentTopic)}`
    : 'Easy tech and marketing news';

  return (
    <>
      <div className="section-label">
        <span>{title}</span>
      </div>
      <NewsBriefing onIndustryChange={setCurrentTopic} />
    </>
  );
}

