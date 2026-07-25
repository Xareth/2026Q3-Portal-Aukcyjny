/**
 * Opis: Provider stylów Ant Design (zapobiega FOUC w App Router) + globalny ConfigProvider (motyw, locale PL).
 */
'use client';

import React from 'react';
import { createCache, extractStyle, StyleProvider } from '@ant-design/cssinjs';
import type Entity from '@ant-design/cssinjs/es/Cache';
import { useServerInsertedHTML } from 'next/navigation';
import { ConfigProvider, App } from 'antd';
import plPL from 'antd/locale/pl_PL';
import { appleDarkTheme } from '@/styles/theme';
import BrandingEffect from '@/components/BrandingEffect';

export function AntdRegistry({ children }: { children: React.ReactNode }) {
  const cache = React.useMemo<Entity>(() => createCache(), []);
  const isServerInserted = React.useRef<boolean>(false);

  useServerInsertedHTML(() => {
    if (isServerInserted.current) return;
    isServerInserted.current = true;
    return <style id="antd" dangerouslySetInnerHTML={{ __html: extractStyle(cache, true) }} />;
  });

  return (
    <StyleProvider cache={cache}>
      <ConfigProvider theme={appleDarkTheme} locale={plPL}>
        <App>
          <BrandingEffect />
          {children}
        </App>
      </ConfigProvider>
    </StyleProvider>
  );
}
