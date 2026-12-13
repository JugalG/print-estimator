import { Badge, Button, Group, Paper, Stack, Table, Text, TextInput, Title } from '@mantine/core'
import { IconPlus, IconSearch } from '@tabler/icons-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAppData } from '../data/AppData'
import type { Estimate } from '../data/types'
import { calcQuantity } from '../engine/calc'
import { dateIN, money, n } from '../engine/format'

export function useEstimateSummary() {
  const { factors } = useAppData()
  return (e: Estimate) => {
    const q = e.spec.quantities[0]
    if (!q) return null
    return calcQuantity({ spec: e.spec, steps: e.steps, pricing: e.pricing, factors }, q)
  }
}

export function EstimatesPage() {
  const { data } = useAppData()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const summary = useEstimateSummary()

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return [...data.estimates]
      .filter((e) => !s || [e.number, e.title, e.client].some((x) => (x ?? '').toLowerCase().includes(s)))
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
  }, [data.estimates, q])

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Title order={2}>Estimates</Title>
        <Button component={Link} to="/estimates/new" leftSection={<IconPlus size={16} />}>
          New estimate
        </Button>
      </Group>
      <TextInput
        leftSection={<IconSearch size={16} />}
        placeholder="Search by number, job or client"
        value={q}
        onChange={(e) => setQ(e.currentTarget.value)}
        maw={400}
      />
      <Paper withBorder>
        <Table.ScrollContainer minWidth={560}>
          <Table highlightOnHover verticalSpacing="xs">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>No.</Table.Th>
                <Table.Th>Job</Table.Th>
                <Table.Th>Client</Table.Th>
                <Table.Th>Date</Table.Th>
                <Table.Th ta="right">First quantity</Table.Th>
                <Table.Th ta="right">Price</Table.Th>
                <Table.Th ta="right">Profit</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.map((e) => {
                const r = summary(e)
                return (
                  <Table.Tr key={e.id} onClick={() => navigate(`/estimates/${e.id}`)} style={{ cursor: 'pointer' }}>
                    <Table.Td>
                      <Group gap={4} wrap="nowrap">
                        <Text size="sm" fw={600}>
                          {e.number || 'draft'}
                        </Text>
                        {e.sample && (
                          <Badge size="xs" color="orange" variant="light">
                            Sample
                          </Badge>
                        )}
                      </Group>
                    </Table.Td>
                    <Table.Td>{e.title || '—'}</Table.Td>
                    <Table.Td>{e.client || '—'}</Table.Td>
                    <Table.Td className="num">{e.createdAt ? dateIN(new Date(e.createdAt)) : ''}</Table.Td>
                    <Table.Td ta="right" className="num">
                      {r ? `${n(r.qty)} pcs` : '—'}
                    </Table.Td>
                    <Table.Td ta="right" className="num">
                      {r ? money(r.price) : '—'}
                    </Table.Td>
                    <Table.Td ta="right" className="num" c={r && r.profit < 0 ? 'red' : 'teal.7'}>
                      {r ? money(r.profit) : '—'}
                    </Table.Td>
                  </Table.Tr>
                )
              })}
              {rows.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={7}>
                    <Text ta="center" c="dimmed" py="md" size="sm">
                      No estimates yet
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      </Paper>
    </Stack>
  )
}
