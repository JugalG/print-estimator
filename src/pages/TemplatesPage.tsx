import {
  Badge,
  Button,
  Grid,
  Group,
  NavLink,
  Paper,
  Select,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
  Title,
  Tooltip,
  UnstyledButton,
} from '@mantine/core'
import { modals } from '@mantine/modals'
import { IconBrandWhatsapp, IconCopy, IconMail, IconPlus, IconTrash } from '@tabler/icons-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useAppData } from '../data/AppData'
import { renderMessage } from '../data/messages'
import type { MessageTemplate } from '../data/types'
import { calcAll } from '../engine/calc'
import { PLACEHOLDERS } from '../engine/template'
import { copyText } from '../lib/share'
import { newId } from '../lib/store'

export function TemplatesPage() {
  const { data, save, remove, settings, factors } = useAppData()
  const templates = data.message_templates
  const [selectedId, setSelectedId] = useState<string | null>(templates[0]?.id ?? null)
  const selected = templates.find((t) => t.id === selectedId)
  const [draft, setDraft] = useState<MessageTemplate | null>(selected ?? null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    setDraft(selected ? { ...selected } : null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId])

  // Preview with the most recent estimate.
  const sample = useMemo(
    () => [...data.estimates].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))[0],
    [data.estimates],
  )
  const preview = useMemo(() => {
    if (!draft || !sample) return null
    const results = calcAll({ spec: sample.spec, steps: sample.steps, pricing: sample.pricing, factors })
    return renderMessage(draft, sample, results, settings)
  }, [draft, sample, settings, factors])

  const dirty = !!(draft && selected && JSON.stringify(draft) !== JSON.stringify({ ...selected }))

  const commit = async (t: MessageTemplate) => {
    // Only one default per channel.
    const others = t.isDefault
      ? templates.filter((x) => x.id !== t.id && x.channel === t.channel && x.isDefault).map((x) => ({ ...x, isDefault: false }))
      : []
    await save('message_templates', [t, ...others])
  }

  const insert = (key: string) => {
    if (!draft) return
    const el = bodyRef.current
    const token = `{${key}}`
    const start = el?.selectionStart ?? draft.body.length
    const end = el?.selectionEnd ?? draft.body.length
    const body = draft.body.slice(0, start) + token + draft.body.slice(end)
    setDraft({ ...draft, body })
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + token.length, start + token.length)
    })
  }

  const add = async (from?: MessageTemplate) => {
    const t: MessageTemplate = from
      ? { ...from, id: newId(), name: `${from.name} (copy)`, isDefault: false }
      : { id: newId(), name: 'New template', channel: 'whatsapp', subject: '', body: 'Hello {client},\n\n', isDefault: false }
    await save('message_templates', t)
    setSelectedId(t.id)
  }

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Title order={2}>Message templates</Title>
        <Button leftSection={<IconPlus size={16} />} onClick={() => add()}>
          New template
        </Button>
      </Group>
      <Grid gutter="sm">
        <Grid.Col span={{ base: 12, md: 3 }}>
          <Paper withBorder p={4}>
            {templates.map((t) => (
              <NavLink
                key={t.id}
                active={t.id === selectedId}
                label={t.name}
                description={t.channel === 'email' ? 'Email' : 'WhatsApp'}
                leftSection={t.channel === 'email' ? <IconMail size={16} /> : <IconBrandWhatsapp size={16} />}
                rightSection={t.isDefault ? <Badge size="xs">Default</Badge> : null}
                onClick={() => setSelectedId(t.id)}
              />
            ))}
          </Paper>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 9 }}>
          {draft ? (
            <Grid gutter="sm">
              <Grid.Col span={{ base: 12, lg: 7 }}>
                <Paper withBorder p="sm">
                  <Stack gap="xs">
                    <Group grow align="flex-end">
                      <TextInput label="Name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.currentTarget.value })} />
                      <Select
                        label="For"
                        allowDeselect={false}
                        data={[
                          { value: 'whatsapp', label: 'WhatsApp' },
                          { value: 'email', label: 'Email' },
                        ]}
                        value={draft.channel}
                        onChange={(v) => v && setDraft({ ...draft, channel: v as MessageTemplate['channel'] })}
                      />
                    </Group>
                    {draft.channel === 'email' && (
                      <TextInput label="Subject" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.currentTarget.value })} />
                    )}
                    <Textarea
                      ref={bodyRef}
                      label="Message"
                      description={draft.channel === 'whatsapp' ? 'WhatsApp: *bold*, _italic_' : undefined}
                      autosize
                      minRows={10}
                      value={draft.body}
                      onChange={(e) => setDraft({ ...draft, body: e.currentTarget.value })}
                    />
                    <div>
                      <Text size="xs" fw={600} mb={4}>
                        Tap to insert
                      </Text>
                      <Group gap={4}>
                        {PLACEHOLDERS.map((p) => (
                          <Tooltip key={p.key} label={p.help}>
                            <UnstyledButton onClick={() => insert(p.key)}>
                              <Badge variant="outline" style={{ cursor: 'pointer', textTransform: 'none' }}>
                                {`{${p.key}}`}
                              </Badge>
                            </UnstyledButton>
                          </Tooltip>
                        ))}
                      </Group>
                    </div>
                    <Switch
                      label={`Default for ${draft.channel === 'email' ? 'email' : 'WhatsApp'}`}
                      checked={draft.isDefault}
                      onChange={(e) => setDraft({ ...draft, isDefault: e.currentTarget.checked })}
                    />
                    <Group gap="xs">
                      <Button onClick={() => commit(draft)} disabled={!dirty}>
                        Save
                      </Button>
                      <Button variant="default" leftSection={<IconCopy size={16} />} onClick={() => add(draft)}>
                        Clone
                      </Button>
                      <Button
                        variant="subtle"
                        color="red"
                        leftSection={<IconTrash size={16} />}
                        onClick={() =>
                          modals.openConfirmModal({
                            title: 'Delete this template?',
                            labels: { confirm: 'Delete', cancel: 'Cancel' },
                            confirmProps: { color: 'red' },
                            onConfirm: async () => {
                              await remove('message_templates', draft.id)
                              setSelectedId(templates.find((t) => t.id !== draft.id)?.id ?? null)
                            },
                          })
                        }
                      >
                        Delete
                      </Button>
                    </Group>
                  </Stack>
                </Paper>
              </Grid.Col>
              <Grid.Col span={{ base: 12, lg: 5 }}>
                <Paper withBorder p="sm">
                  <Group justify="space-between" mb="xs">
                    <Text fw={600} size="sm">
                      Preview
                    </Text>
                    {preview && (
                      <Button size="compact-xs" variant="light" onClick={() => copyText(preview.body, 'Preview')}>
                        Copy
                      </Button>
                    )}
                  </Group>
                  <Text size="xs" c="dimmed" mb="xs">
                    Using {sample ? `${sample.number || 'draft'} ${sample.title}` : 'no estimate yet'}
                  </Text>
                  {preview ? (
                    <Paper bg="gray.0" p="sm">
                      {draft.channel === 'email' && (
                        <Text size="sm" mb="xs">
                          <b>Subject:</b> {preview.subject}
                        </Text>
                      )}
                      <pre className="message-preview">{preview.body}</pre>
                    </Paper>
                  ) : (
                    <Text size="sm" c="dimmed">
                      Save an estimate to see a preview.
                    </Text>
                  )}
                </Paper>
              </Grid.Col>
            </Grid>
          ) : (
            <Text c="dimmed">Pick or create a template.</Text>
          )}
        </Grid.Col>
      </Grid>
    </Stack>
  )
}
