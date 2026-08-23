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
import { themeForMode } from '@/styles/theme';
import BrandingEffect from '@/components/BrandingEffect';
import { ThemeModeProvider, useThemeMode } from '@/components/ThemeModeProvider';

/** Wnętrze rejestru — osobno, bo useThemeMode wymaga bycia pod ThemeModeProvider. */
function AntdConfig({ children }: { children: React.ReactNode }) {
  const { mode } = useThemeMode();
  return (
    <ConfigProvider theme={themeForMode(mode)} locale={plPL}>
      <App>
        <BrandingEffect />
        {children}
      </App>
    </ConfigProvider>
  );
}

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
      <ThemeModeProvider>
        <AntdConfig>{children}</AntdConfig>
      </ThemeModeProvider>
    </StyleProvider>
  );
}
