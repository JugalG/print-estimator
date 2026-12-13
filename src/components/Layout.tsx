import { ActionIcon, AppShell, Badge, Group, NavLink, Text, Tooltip, UnstyledButton } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import {
  IconBook2,
  IconFileInvoice,
  IconHome,
  IconLogout,
  IconMessage2,
  IconSettings,
} from '@tabler/icons-react'
import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAppData } from '../data/AppData'

const NAV = [
  { to: '/', label: 'Home', icon: IconHome },
  { to: '/estimates', label: 'Estimates', icon: IconFileInvoice },
  { to: '/rates', label: 'Rate book', icon: IconBook2 },
  { to: '/templates', label: 'Messages', icon: IconMessage2 },
  { to: '/settings', label: 'Settings', icon: IconSettings },
]

function isActive(path: string, to: string) {
  return to === '/' ? path === '/' : path.startsWith(to)
}

export function Layout({ children, signOut }: { children: ReactNode; signOut: (() => void) | null }) {
  const mobile = useMediaQuery('(max-width: 48em)')
  const { pathname } = useLocation()
  const { store, settings } = useAppData()

  return (
    <AppShell
      header={{ height: 56 }}
      navbar={{ width: 220, breakpoint: 'sm', collapsed: { mobile: true } }}
      footer={{ height: mobile ? 64 : 0 }}
      padding={mobile ? 'xs' : 'md'}
    >
      <AppShell.Header className="no-print">
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Group gap="xs" wrap="nowrap">
            <Text fw={700}>Print Estimator</Text>
            {store.kind === 'local' && (
              <Tooltip label="No Supabase settings: data is kept only in this browser">
                <Badge color="orange" variant="light">
                  Demo
                </Badge>
              </Tooltip>
            )}
          </Group>
          <Group gap="xs" wrap="nowrap">
            <Text size="sm" c="dimmed" truncate maw={180} visibleFrom="xs">
              {settings.company}
            </Text>
            {signOut && (
              <Tooltip label="Sign out">
                <ActionIcon variant="subtle" color="gray" onClick={signOut} aria-label="Sign out">
                  <IconLogout size={18} />
                </ActionIcon>
              </Tooltip>
            )}
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="xs" className="no-print">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            component={Link}
            to={n.to}
            label={n.label}
            leftSection={<n.icon size={18} />}
            active={isActive(pathname, n.to)}
          />
        ))}
      </AppShell.Navbar>

      <AppShell.Main>{children}</AppShell.Main>

      {mobile && (
        <AppShell.Footer className="no-print">
          <Group h="100%" grow gap={0}>
            {NAV.map((n) => {
              const active = isActive(pathname, n.to)
              return (
                <UnstyledButton
                  key={n.to}
                  component={Link}
                  to={n.to}
                  style={{ textAlign: 'center', color: active ? 'var(--mantine-color-indigo-7)' : 'var(--mantine-color-gray-6)' }}
                >
                  <n.icon size={22} style={{ display: 'block', margin: '0 auto' }} />
                  <Text size="10px" fw={active ? 700 : 500}>
                    {n.label}
                  </Text>
                </UnstyledButton>
              )
            })}
          </Group>
        </AppShell.Footer>
      )}
    </AppShell>
  )
}
