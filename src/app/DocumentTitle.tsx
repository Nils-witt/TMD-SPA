import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { documentTitle } from './pageTitle';

/** Keeps the browser tab title in sync with the current page. */
function DocumentTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = documentTitle(pathname);
  }, [pathname]);
  return null;
}

export default DocumentTitle;
