import { ROUTES } from '@/lib/routes';
import TransitionLink from '@/components/transitions/TransitionLink';

/** 404：无效 slug（/flower/xxx、/read/xxx）与未知路径都落到这里 */
export default function NotFound() {
  return (
    <main className="notfound">
      <h1 className="notfound-title">404</h1>
      <TransitionLink href={ROUTES.home} className="notfound-link">
        返回首页
      </TransitionLink>
    </main>
  );
}
