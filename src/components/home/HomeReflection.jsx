'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import ReflectionCard from '@/components/read/ReflectionCard';
import Epilogue from '@/components/epilogue/Epilogue';
import s from './HomeReflection.module.css';

/**
 * 首页的感想区 + 结语页
 *
 * 流程：写感想 → 提交 → 感想区淡出（0.45s）→ 整屏结语淡入并自动播完动画。
 * 结语是覆盖层（固定定位、100dvh），底层页面不参与滚动；Esc 可以回到首页感想区。
 */
export default function HomeReflection() {
  const [leaving, setLeaving] = useState(false);
  const [epilogueOpen, setEpilogueOpen] = useState(false);
  const timerRef = useRef(null);

  const handleSubmitted = useCallback(() => {
    setLeaving(true);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setEpilogueOpen(true), 460);
  }, []);

  const handleExit = useCallback(() => {
    setEpilogueOpen(false);
    setLeaving(false);
  }, []);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  return (
    <>
      <div className={`${s.wrap} ${leaving ? s.leaving : ''}`} aria-hidden={epilogueOpen || undefined}>
        <ReflectionCard slug="home" bleed={false} onSubmitted={handleSubmitted} />
      </div>

      <Epilogue open={epilogueOpen} onExit={handleExit} />
    </>
  );
}
