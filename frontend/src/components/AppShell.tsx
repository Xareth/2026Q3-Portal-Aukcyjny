'use client';

import React, { useState } from 'react';
import { Layout, Menu, Typography, Tag, Button, Dropdown, Avatar, Grid, Modal, Descriptions, Tooltip } from 'antd';
import {
  CarOutlined, AppstoreOutlined, TeamOutlined, MenuOutlined, SettingOutlined,
  DollarOutlined, LogoutOutlined, UserOutlined, TrophyOutlined, QuestionCircleOutlined, CalendarOutlined,
  PhoneOutlined, MailOutlined, ReadOutlined, FileTextOutlined, SafetyCertificateOutlined,
  SunOutlined, MoonOutlined,
} from '@ant-design/icons';
import { usePathname, useRouter } from 'next/navigation';
import { useSWRConfig } from 'swr';
import { useAuthStore } from '@/stores/authStore';
import { useBranding, hasContact } from '@/lib/useBranding';
import NotificationBell from '@/components/NotificationBell';
import { useThemeMode } from '@/components/ThemeModeProvider';
import type { Role } from '@/types';

const { Sider, Header, Content } = Layout;
const { Title, Text } = Typography;

const ROLE_LABEL: Record<Role, { label: string; color: string }> = {
  ADMIN: { label: 'Administrator', color: 'red' },
  IMPORTER_EDITOR: { label: 'Importer', color: 'blue' },
  DEALER: { label: 'Dealer', color: 'green' },
};

function menuForRole(role: Role) {
  if (role === 'DEALER') {
    return [
      { key: '/dealer/aukcje', icon: <TrophyOutlined />, label: 'Aukcje' },
      { key: '/dealer/zapowiedzi', icon: <CalendarOutlined />, label: 'Planowane aukcje' },
      { key: '/dealer/moje-oferty', icon: <DollarOutlined />, label: 'Moje oferty' },
      { key: '/pomoc', icon: <ReadOutlined />, label: 'Instrukcja' },
    ];
  }
  const items: any[] = [
    { key: '/importer/aukcje', icon: <TrophyOutlined />, label: 'Aukcje i ogłoszenia' },
    {
      key: 'slowniki',
      icon: <AppstoreOutlined />,
      label: 'Słowniki',
      children: [
        { key: '/importer/slownik', label: 'Wyposażenie' },
        { key: '/importer/slownik-pojazdow', label: 'Marki i modele' },
        { key: '/importer/slowniki-proste', label: 'Cechy pojazdu' },
      ],
    },
  ];
  if (role === 'ADMIN') {
    items.push({ key: '/importer/uzytkownicy', icon: <TeamOutlined />, label: 'Użytkownicy' });
    items.push({ key: '/importer/ustawienia', icon: <SettingOutlined />, label: 'Ustawienia' });
  }
  items.push({ key: '/pomoc', icon: <ReadOutlined />, label: 'Instrukcja' });
  return items;
}

/** Zbiera klucze-liście (ścieżki) z menu, także z pozycji zagnieżdżonych. */
function leafKeys(items: any[]): string[] {
  const out: string[] = [];
  for (const i of items) {
    if (i.children) out.push(...leafKeys(i.children));
    else if (typeof i.key === 'string' && i.key.startsWith('/')) out.push(i.key);
  }
  return out;
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const { mutate: swrMutate } = useSWRConfig();
  const [collapsed, setCollapsed] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const screens = Grid.useBreakpoint();
  const isMobile = !screens.lg;
  const branding = useBranding();
  const { mode, toggle } = useThemeMode();

  if (!user) return null;
  const items = menuForRole(user.role);

  // Dopasuj zaznaczenie do najdłuższego pasującego prefiksu (uwzględnia pozycje zagnieżdżone)
  const selected =
    leafKeys(items).filter((k) => pathname.startsWith(k)).sort((a, b) => b.length - a.length)[0] || pathname;

  const handleLogout = async () => {
    // Ciasteczko sesji kasuje serwer — dopiero potem wracamy na ekran logowania.
    await logout();
    // Bez tego cache SWR przeżywa wylogowanie i po zalogowaniu na inne konto
    // w tej samej karcie widać przez chwilę powiadomienia i oferty poprzednika.
    await swrMutate(() => true, undefined, { revalidate: false });
    router.replace('/login');
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {/* Na mobile panel boczny wysuwa się jako nakładka nad treścią */}
      {isMobile && !collapsed && (
        <div
          onClick={() => setCollapsed(true)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 90 }}
        />
      )}
      {/* Skip-link — pierwszy element w kolejności Tab, pozwala pominąć menu */}
      <a href="#tresc-glowna" className="skip-link">Przejdź do treści</a>
      <Sider
        trigger={null}
        collapsible
        collapsed={collapsed}
        collapsedWidth={0}
        width={240}
        breakpoint="lg"
        onBreakpoint={(broken) => setCollapsed(broken)}
        style={
          isMobile
            ? { position: 'fixed', height: '100vh', left: 0, top: 0, zIndex: 100, borderRight: '1px solid var(--hairline)' }
            : { borderRight: '1px solid var(--hairline)' }
        }
      >
        <div style={{ padding: '20px 16px', display: 'flex', alignItems: 'center', gap: 10 }}>
          {branding.logoUrl ? (
            <img src={branding.logoUrl} alt="logo" style={{ maxHeight: 32, maxWidth: 160, objectFit: 'contain' }} />
          ) : (
            <>
              <CarOutlined style={{ fontSize: 24, color: '#0a84ff' }} />
              <Title level={5} style={{ margin: 0 }}>{branding.portalName}</Title>
            </>
          )}
        </div>
        {/* Landmark nawigacji — pozwala czytnikom ekranu przeskoczyć wprost do menu */}
        <nav aria-label="Menu główne">
          <Menu
            theme="dark"
            mode="inline"
            selectedKeys={[selected]}
            defaultOpenKeys={['slowniki']}
            items={items}
            onClick={({ key }) => {
              if (!key.startsWith('/')) return;
              router.push(key);
              if (isMobile) setCollapsed(true);
            }}
          />
        </nav>
      </Sider>
      <Layout>
        <Header
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
            padding: '0 16px', borderBottom: '1px solid var(--hairline)',
          }}
        >
          <Button
            type="text"
            icon={<MenuOutlined />}
            onClick={() => setCollapsed((c) => !c)}
            style={{ fontSize: 18 }}
            aria-label="Przełącz menu"
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {hasContact(branding) && (
              <Button type="text" icon={<QuestionCircleOutlined />} onClick={() => setHelpOpen(true)}>
                {!isMobile && 'Pomoc'}
              </Button>
            )}
            <Tooltip title={mode === 'dark' ? 'Przełącz na motyw jasny' : 'Przełącz na motyw ciemny'}>
              <Button
                type="text"
                icon={mode === 'dark' ? <SunOutlined /> : <MoonOutlined />}
                onClick={toggle}
                aria-label={mode === 'dark' ? 'Przełącz na motyw jasny' : 'Przełącz na motyw ciemny'}
                aria-pressed={mode === 'light'}
              />
            </Tooltip>
            <NotificationBell />
            <Tag color={ROLE_LABEL[user.role].color}>{ROLE_LABEL[user.role].label}</Tag>
            <Dropdown
              menu={{
                items: [
                  { key: 'profil', icon: <UserOutlined />, label: 'Profil', onClick: () => router.push('/profil') },
                  { key: 'instrukcja', icon: <ReadOutlined />, label: 'Instrukcja', onClick: () => router.push('/pomoc') },
                  { key: 'regulamin', icon: <FileTextOutlined />, label: 'Regulamin', onClick: () => router.push('/regulamin') },
                  { key: 'prywatnosc', icon: <SafetyCertificateOutlined />, label: 'Polityka prywatności', onClick: () => router.push('/polityka-prywatnosci') },
                  { type: 'divider' },
                  { key: 'logout', icon: <LogoutOutlined />, label: 'Wyloguj', onClick: handleLogout },
                ],
              }}
            >
              {/*
                Ant Design nadaje elementowi Header `line-height: 64px`. Bez własnej
                wartości dziedziczył ją dwuwierszowy blok użytkownika: nazwisko
                wychodziło ponad pasek, a nazwa firmy spadała pod niego.
                Stąd jawne `lineHeight` i przycinanie długich nazw wielokropkiem.
              */}
              <Button
                type="text"
                style={{
                  height: 'auto', padding: '4px 8px', lineHeight: 1.25,
                  display: 'flex', alignItems: 'center', maxWidth: 240,
                }}
              >
                <Avatar size="small" icon={<UserOutlined />} style={{ marginRight: 8, flexShrink: 0 }} />
                <span
                  style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'flex-start',
                    lineHeight: 1.25, minWidth: 0, overflow: 'hidden',
                  }}
                >
                  <Text strong style={{ lineHeight: 1.25, maxWidth: 180 }} ellipsis>{user.fullName}</Text>
                  {user.companyName && (
                    <Text type="secondary" style={{ fontSize: 12, lineHeight: 1.25, maxWidth: 180 }} ellipsis>
                      {user.companyName}
                    </Text>
                  )}
                </span>
              </Button>
            </Dropdown>
          </div>
        </Header>
        <Content id="tresc-glowna" tabIndex={-1} style={{ padding: 24, overflow: 'auto' }}>{children}</Content>
      </Layout>

      <Modal
        title="Pomoc i kontakt"
        open={helpOpen}
        onCancel={() => setHelpOpen(false)}
        footer={null}
      >
        <Descriptions column={1} size="small" styles={{ label: { width: 120 } }}>
          {branding.contactPersonName && (
            <Descriptions.Item label="Kontakt">{branding.contactPersonName}</Descriptions.Item>
          )}
          {branding.contactPhone && (
            <Descriptions.Item label={<><PhoneOutlined /> Telefon</>}>
              <a href={`tel:${branding.contactPhone.replace(/\s/g, '')}`}>{branding.contactPhone}</a>
            </Descriptions.Item>
          )}
          {branding.contactEmail && (
            <Descriptions.Item label={<><MailOutlined /> E-mail</>}>
              <a href={`mailto:${branding.contactEmail}`}>{branding.contactEmail}</a>
            </Descriptions.Item>
          )}
        </Descriptions>
        {branding.helpText && (
          <Text style={{ display: 'block', marginTop: 8, whiteSpace: 'pre-line' }} type="secondary">
            {branding.helpText}
          </Text>
        )}
      </Modal>
    </Layout>
  );
}
