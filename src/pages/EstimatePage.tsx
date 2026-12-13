import {
  Alert,
  Badge,
  Box,
  Button,
  Drawer,
  Grid,
  Group,
  Menu,
  NumberInput,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { modals } from '@mantine/modals'
import { notifications } from '@mantine/notifications'
import { IconAdjustments, IconArrowLeft, IconCopy, IconDeviceFloppy, IconDots, IconTrash } from '@tabler/icons-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { OutputPanel } from '../components/estimate/OutputPanel'
import { ClientQuoteSheet, InternalSheet } from '../components/estimate/PrintSheet'
import { ProfitPanel, QuantitySwitch, QuantityTable } from '../components/estimate/ProfitPanel'
import { SpecEditor } from '../components/estimate/SpecEditor'
import { StepList } from '../components/estimate/StepList'
import { useAppData } from '../data/AppData'
import { autoSpecLine, newEstimate } from '../data/steps'
import type { Estimate } from '../data/types'
import { calcAll, type CalcInput } from '../engine/calc'
import { money, money2, pct } from '../engine/format'
import type { JobSpec, Pricing, Step } from '../engine/types'
import { newId } from '../lib/store'

export function EstimatePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data, settings, factors, save, remove, nextNumber } = useAppData()
  const mobile = useMediaQuery('(max-width: 62em)')
  const stored = data.estimates.find((e) => e.id === id)

  const [draft, setDraft] = useState<Estimate | null>(null)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [printKind, setPrintKind] = useState<'client' | 'internal' | null>(null)
  const [panelOpen, setPanelOpen] = useState(false)

  // Load once per estimate id. Later edits live in the draft until saved.
  useEffect(() => {
    if (id === 'new') setDraft(newEstimate(settings))
    else if (stored) setDraft(structuredClone(stored))
    else setDraft(null)
    setDirty(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  useEffect(() => {
    if (!printKind) return
    const t = setTimeout(() => {
      window.print()
      setPrintKind(null)
    }, 50)
    return () => clearTimeout(t)
  }, [printKind])

  const update = useCallback((patch: Partial<Estimate>) => {
    setDraft((d) => (d ? { ...d, ...patch } : d))
    setDirty(true)
  }, [])

  const input: CalcInput | null = useMemo(
    () => (draft ? { spec: draft.spec, steps: draft.steps, pricing: draft.pricing, factors } : null),
    [draft, factors],
  )
  const results = useMemo(() => (input ? calcAll(input) : []), [input])

  if (!draft || !input) {
    return (
      <Stack>
        <Text>This estimate was not found.</Text>
        <Button component={Link} to="/estimates" variant="default" w={200}>
          Back to estimates
        </Button>
      </Stack>
    )
  }

  const focusQty = draft.focusQty && results.some((r) => r.qty === draft.focusQty) ? draft.focusQty : results[0]?.qty ?? 0
  const focus = results.find((r) => r.qty === focusQty)
  const setFocus = (q: number) => setDraft((d) => (d ? { ...d, focusQty: q } : d))
  const setSpec = (p: Partial<JobSpec>) => update({ spec: { ...draft.spec, ...p } })
  const setPricing = (p: Partial<Pricing>) => update({ pricing: { ...draft.pricing, ...p } })
  const setSteps = (steps: Step[]) => update({ steps })

  const doSave = async () => {
    setSaving(true)
    try {
      let rec = draft
      if (!rec.number || rec.number === 'SAMPLE') {
        const num = await nextNumber('quote')
        rec = { ...rec, number: `${settings.quotePrefix}${String(num).padStart(4, '0')}` }
      }
      const ok = await save('estimates', rec)
      if (ok) {
        setDraft(rec)
        setDirty(false)
        notifications.show({ color: 'teal', message: `Saved ${rec.number}` })
        if (id === 'new') navigate(`/estimates/${rec.id}`, { replace: true })
      }
    } catch (e) {
      notifications.show({ color: 'red', title: 'Could not save', message: e instanceof Error ? e.message : String(e) })
    } finally {
      setSaving(false)
    }
  }

  const duplicate = async () => {
    const copy: Estimate = {
      ...structuredClone(draft),
      id: newId(),
      number: '',
      title: `${draft.title} (copy)`,
      createdAt: new Date().toISOString(),
      steps: draft.steps.map((s) => ({ ...s, id: newId() })),
    }
    delete copy.sample
    const num = await nextNumber('quote')
    copy.number = `${settings.quotePrefix}${String(num).padStart(4, '0')}`
    if (await save('estimates', copy)) navigate(`/estimates/${copy.id}`)
  }

  const del = () =>
    modals.openConfirmModal({
      title: 'Delete this estimate?',
      labels: { confirm: 'Delete', cancel: 'Cancel' },
      confirmProps: { color: 'red' },
      onConfirm: async () => {
        if (id !== 'new') await remove('estimates', draft.id)
        navigate('/estimates')
      },
    })

  const profitPanel = (
    <ProfitPanel input={input} results={results} focus={focus} onFocus={setFocus} onPricing={setPricing} />
  )

  return (
    <>
      <div className="screen-only">
        <Stack gap="sm">
          <Group justify="space-between" gap="xs" wrap="nowrap">
            <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
              <Button component={Link} to="/estimates" variant="subtle" color="gray" size="compact-sm" px={4} aria-label="Back">
                <IconArrowLeft size={18} />
              </Button>
              <Text fw={700} truncate>
                {draft.number || 'New estimate'}
              </Text>
              {draft.sample && (
                <Badge color="orange" variant="light">
                  Sample
                </Badge>
              )}
              {dirty && (
                <Badge color="yellow" variant="light">
                  Unsaved
                </Badge>
              )}
            </Group>
            <Group gap="xs" wrap="nowrap">
              <Button leftSection={<IconDeviceFloppy size={16} />} onClick={doSave} loading={saving} disabled={!dirty && id !== 'new'}>
                Save
              </Button>
              <Menu position="bottom-end">
                <Menu.Target>
                  <Button variant="default" px="xs" aria-label="More actions">
                    <IconDots size={16} />
                  </Button>
                </Menu.Target>
                <Menu.Dropdown>
                  <Menu.Item leftSection={<IconCopy size={14} />} onClick={duplicate} disabled={id === 'new'}>
                    Duplicate as new quote
                  </Menu.Item>
                  <Menu.Item leftSection={<IconTrash size={14} />} color="red" onClick={del}>
                    Delete
                  </Menu.Item>
                </Menu.Dropdown>
              </Menu>
            </Group>
          </Group>

          {mobile && focus && (
            <Paper withBorder p="xs" className="mobile-summary" shadow="xs">
              <Group justify="space-between" wrap="nowrap" gap="xs">
                <div style={{ minWidth: 0 }}>
                  <Text size="xs" c="dimmed">
                    {focus.qty.toLocaleString('en-IN')} pcs · {draft.pricing.mode} {draft.pricing.pct}%
                  </Text>
                  <Text fw={700} className="num">
                    {money(focus.price)} · {money2(focus.perPiece)}/pc
                  </Text>
                  <Text size="xs" c={focus.profit < 0 ? 'red' : 'teal.7'} className="num">
                    Profit {money(focus.profit)} · margin {pct(focus.marginPct)}
                  </Text>
                </div>
                <Button size="xs" variant="light" leftSection={<IconAdjustments size={14} />} onClick={() => setPanelOpen(true)}>
                  Adjust
                </Button>
              </Group>
              <Box mt={6}>
                <QuantitySwitch results={results} focusQty={focusQty} onFocus={setFocus} />
              </Box>
            </Paper>
          )}

          <Grid gutter="sm">
            <Grid.Col span={{ base: 12, md: 7, lg: 8 }}>
              <Stack gap="sm">
                <Paper withBorder p="sm">
                  <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
                    <TextInput label="Job title" placeholder="e.g. A4 pamphlet" value={draft.title} onChange={(e) => update({ title: e.currentTarget.value })} />
                    <TextInput label="Client" placeholder="Client or company name" value={draft.client} onChange={(e) => update({ client: e.currentTarget.value })} />
                  </SimpleGrid>
                </Paper>
                <SpecEditor
                  spec={draft.spec}
                  onChange={setSpec}
                  focusQty={focusQty}
                  description={draft.description ?? ''}
                  autoDescription={autoSpecLine(draft)}
                  onDescription={(v) => update({ description: v })}
                />
                {results.some((r) => r.errors.length > 0) && (
                  <Alert color="red" p="xs">
                    Some steps have a formula problem and count as zero. Open the step to fix it.
                  </Alert>
                )}
                <StepList
                  steps={draft.steps}
                  results={focus?.steps}
                  onChange={setSteps}
                  onMaterialAdded={(m) => {
                    setSpec({ sheetW: m.sheetW, sheetH: m.sheetH, sheetUnit: m.sheetUnit, gsm: m.gsm })
                    notifications.show({ message: `Sheet size and GSM set from ${m.name}` })
                  }}
                />
                {mobile && <QuantityTable results={results} focusQty={focusQty} onFocus={setFocus} basis={draft.pricing.quoteBasis} />}
                <OutputPanel estimate={draft} results={results} focus={focus} onPrint={setPrintKind} />
                <Paper withBorder p="sm">
                  <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xs">
                    <TextInput label="Delivery" value={draft.deliveryDays} onChange={(e) => update({ deliveryDays: e.currentTarget.value })} />
                    <TextInput label="Payment terms" value={draft.paymentTerms} onChange={(e) => update({ paymentTerms: e.currentTarget.value })} />
                    <NumberInput
                      label="Valid for (days)"
                      min={0}
                      value={draft.validDays}
                      onChange={(v) => update({ validDays: v === '' ? 0 : Number(v) })}
                    />
                  </SimpleGrid>
                  <Textarea
                    mt="xs"
                    label="Notes on the quote"
                    autosize
                    minRows={2}
                    value={draft.notes}
                    onChange={(e) => update({ notes: e.currentTarget.value })}
                  />
                </Paper>
              </Stack>
            </Grid.Col>
            {!mobile && (
              <Grid.Col span={{ base: 12, md: 5, lg: 4 }}>
                <Stack gap="sm" className="sticky-panel">
                  {profitPanel}
                  <QuantityTable results={results} focusQty={focusQty} onFocus={setFocus} basis={draft.pricing.quoteBasis} />
                </Stack>
              </Grid.Col>
            )}
          </Grid>
        </Stack>

        <Drawer opened={panelOpen} onClose={() => setPanelOpen(false)} position="bottom" size="90%" title="Adjust pricing">
          {profitPanel}
        </Drawer>
      </div>

      <div className="print-only">
        {printKind === 'client' && <ClientQuoteSheet e={draft} results={results} s={settings} />}
        {printKind === 'internal' && <InternalSheet e={draft} results={results} s={settings} />}
      </div>
    </>
  )
}
