'use client';

import { getComponentDisplayName, getOptionDisplayName, getPropDisplayName } from '../displayText';
import { themeLayoutBuilderContent } from '../ThemeLayoutBuilder.content';
import styles from '../ThemeLayoutBuilder.module.css';
import { cx } from 'base/classname';
import type { DialogState, DraftLayoutMode, FlatNode, NodeDraft } from 'domain/template';
import { ALIGN_OPTIONS } from 'domain/template';
import { type ReactNode, useEffect, useRef } from 'react';
import { Box, Button, Checkbox, Dropdown, type DropdownOption, Heading, Input, Label, Text, TextArea } from 'ui/base';

interface NodeEditDialogProps {
  dialogState: DialogState | null;
  dialogError: string;
  containerNodes: FlatNode[];
  rootId: string;
  onClose: () => void;
  onUpdateDraft: <K extends keyof NodeDraft>(key: K, value: NodeDraft[K]) => void;
  onUpdateDraftProp: (name: string, value: string | boolean) => void;
  onSave: () => void;
}

interface FieldProps {
  children: ReactNode;
  label: ReactNode;
  required?: boolean;
  wide?: boolean;
}

function RequiredMark() {
  return (
    <Box as="span" className={styles.required}>
      *
    </Box>
  );
}

function Field({ children, label, required = false, wide = false }: FieldProps) {
  return (
    <Label className={cx(styles.field, wide && styles.fieldWide)}>
      <Text as="span" size="xs" variant="secondary" weight="bold">
        {label}
        {required ? (
          <>
            {' '}
            <RequiredMark />
          </>
        ) : null}
      </Text>
      {children}
    </Label>
  );
}

interface TextInputFieldProps {
  disabled?: boolean;
  label: ReactNode;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  type?: 'number' | 'text';
  value: string | number;
  wide?: boolean;
}

function TextInputField({
  disabled,
  label,
  onChange,
  placeholder,
  required,
  type = 'text',
  value,
  wide,
}: TextInputFieldProps) {
  return (
    <Field label={label} required={required} wide={wide}>
      <Input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        placeholder={placeholder}
        size="sm"
        variant="filled"
      />
    </Field>
  );
}

interface TextAreaFieldProps {
  label: ReactNode;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  value: string;
  wide?: boolean;
}

function TextAreaField({ label, onChange, placeholder, required, value, wide }: TextAreaFieldProps) {
  return (
    <Field label={label} required={required} wide={wide}>
      <TextArea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        size="sm"
        variant="filled"
      />
    </Field>
  );
}

interface SelectFieldProps {
  wide?: boolean;
  disabled?: boolean;
  label: ReactNode;
  onChange: (value: string) => void;
  options: DropdownOption[];
  required?: boolean;
  value: string;
}

function SelectField({ wide, disabled, label, onChange, options, required, value }: SelectFieldProps) {
  return (
    <Field label={label} required={required} wide={wide}>
      <Dropdown
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        options={options}
        size="sm"
        variant="filled"
      />
    </Field>
  );
}

function toPropFieldValue(value: unknown) {
  return typeof value === 'string' ? value : '';
}

export function NodeEditDialog({
  dialogState,
  dialogError,
  containerNodes,
  rootId,
  onClose,
  onUpdateDraft,
  onUpdateDraftProp,
  onSave,
}: NodeEditDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nodeId = dialogState?.draft.nodeId;
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    dialog.showModal();
    return () => dialog.close();
  }, [nodeId]);

  if (!dialogState) {
    return null;
  }

  const defaultOption = themeLayoutBuilderContent.dialog.defaultOption;
  const { draft, descriptor } = dialogState;
  const isAbsolute = draft.layoutMode === 'absolute';
  const isRootChild = draft.parentId === rootId && draft.nodeId !== rootId;
  const alignLabels: Record<string, string> = {
    auto: '自动',
    start: '起始',
    center: '居中',
    end: '末尾',
    stretch: '拉伸',
  };
  const alignOptions = [
    { label: defaultOption, value: '' },
    ...ALIGN_OPTIONS.map((option) => ({ label: alignLabels[option] ?? option, value: option })),
  ];

  return (
    <Box
      as="dialog"
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="node-dialog-title"
      onCancel={onClose}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <Box className={styles.dialogHeader}>
        <Heading id="node-dialog-title" as="h3" size="sm" variant="primary" weight="bold">
          {themeLayoutBuilderContent.dialog.title} · {getComponentDisplayName(descriptor.alias, descriptor.name)}
        </Heading>
        <Button type="button" onClick={onClose} size="sm" variant="secondary">
          {themeLayoutBuilderContent.dialog.close}
        </Button>
      </Box>

      <Box className={styles.dialogBody}>
        {descriptor.props.length > 0 && (
          <Box as="section" className={styles.dialogSection}>
            <Heading as="h4" size="xs" variant="primary" weight="bold">
              {themeLayoutBuilderContent.dialog.componentSectionTitle}
            </Heading>
            <Box className={styles.formGrid}>
              {descriptor.props.map((prop) => {
                const isWide = prop.type === 'string[]' || ['text', 'src', 'href', 'html', 'body'].includes(prop.name);
                const value = draft.props[prop.name];
                const label = getPropDisplayName(prop);

                if (prop.type === 'boolean') {
                  return (
                    <Checkbox
                      key={prop.name}
                      checked={Boolean(value)}
                      label={
                        <>
                          {label}
                          {prop.required ? (
                            <>
                              {' '}
                              <RequiredMark />
                            </>
                          ) : null}
                        </>
                      }
                      onCheckedChange={(checked) => onUpdateDraftProp(prop.name, checked)}
                    />
                  );
                }

                if (prop.enum?.length) {
                  return (
                    <SelectField
                      key={prop.name}
                      label={label}
                      required={prop.required}
                      value={toPropFieldValue(value)}
                      onChange={(nextValue) => onUpdateDraftProp(prop.name, nextValue)}
                      options={[
                        {
                          label: themeLayoutBuilderContent.dialog.emptyOption,
                          value: '',
                        },
                        ...prop.enum.map((option) => ({
                          label: getOptionDisplayName(option),
                          value: option,
                        })),
                      ]}
                    />
                  );
                }

                return prop.type === 'string[]' ? (
                  <TextAreaField
                    key={prop.name}
                    label={label}
                    required={prop.required}
                    wide={isWide}
                    value={toPropFieldValue(value)}
                    onChange={(nextValue) => onUpdateDraftProp(prop.name, nextValue)}
                    placeholder={prop.description ?? themeLayoutBuilderContent.dialog.arrayPlaceholder}
                  />
                ) : (
                  <TextInputField
                    key={prop.name}
                    label={label}
                    required={prop.required}
                    value={toPropFieldValue(value)}
                    onChange={(nextValue) => onUpdateDraftProp(prop.name, nextValue)}
                    wide={isWide}
                    placeholder={prop.description}
                  />
                );
              })}
            </Box>
          </Box>
        )}
        <Box as="section" className={styles.dialogSection}>
          <Heading as="h4" size="xs" variant="primary" weight="bold">
            {themeLayoutBuilderContent.dialog.layoutSectionTitle}
          </Heading>
          <Box className={styles.formGrid}>
            <SelectField
              wide
              label={themeLayoutBuilderContent.dialog.parentLabel}
              required
              value={draft.parentId}
              onChange={(value) => onUpdateDraft('parentId', value)}
              options={containerNodes.map(({ node, depth }) => ({
                label: `${'— '.repeat(depth)}${node.id}`,
                value: node.id,
              }))}
            />

            <SelectField
              label="布局方式"
              required
              value={draft.layoutMode}
              onChange={(value) => onUpdateDraft('layoutMode', value as DraftLayoutMode)}
              options={[
                { label: '流式布局', value: 'flow' },
                { label: '网格布局', value: 'grid' },
                { label: '绝对定位', value: 'absolute' },
              ]}
            />

            <TextInputField
              label="排列顺序"
              value={draft.order}
              onChange={(value) => onUpdateDraft('order', value)}
              placeholder={themeLayoutBuilderContent.dialog.orderPlaceholder}
            />

            {!isAbsolute ? (
              <>
                <TextInputField
                  label="宽度"
                  value={draft.width}
                  onChange={(value) => onUpdateDraft('width', value)}
                  placeholder="100% / 240"
                />
                <TextInputField
                  label="高度"
                  value={draft.height}
                  onChange={(value) => onUpdateDraft('height', value)}
                  placeholder={themeLayoutBuilderContent.dialog.sizeOptionalPlaceholder}
                />
              </>
            ) : null}
            {draft.layoutMode === 'grid' ? (
              <>
                <TextInputField
                  label="网格列"
                  value={draft.gridColumn}
                  onChange={(value) => onUpdateDraft('gridColumn', value)}
                  placeholder={themeLayoutBuilderContent.dialog.gridColumnPlaceholder}
                />
                <TextInputField
                  label="网格行"
                  value={draft.gridRow}
                  onChange={(value) => onUpdateDraft('gridRow', value)}
                  placeholder={themeLayoutBuilderContent.dialog.gridRowPlaceholder}
                />
              </>
            ) : null}
            {isRootChild && (
              <SelectField
                label={themeLayoutBuilderContent.dialog.slotLabel}
                value={draft.slot}
                onChange={(value) => onUpdateDraft('slot', value as NodeDraft['slot'])}
                options={[
                  { label: '主体', value: 'body' },
                  { label: '底部', value: 'footer' },
                ]}
              />
            )}
            {!isAbsolute && (
              <>
                {isRootChild && draft.slot !== 'footer' && draft.alias !== 'core.tabbar' ? (
                  <SelectField
                    label="滚动定位"
                    value={draft.pin ?? 'none'}
                    onChange={(value) => onUpdateDraft('pin', value as NodeDraft['pin'])}
                    options={[
                      { label: '随页面滚动', value: 'none' },
                      { label: '吸顶', value: 'sticky' },
                      { label: '右下角悬浮', value: 'floating' },
                    ]}
                  />
                ) : null}
                {['core.row', 'core.grid', 'core.panel', 'core.stack'].includes(draft.alias) ? (
                  <SelectField
                    label="容器滚动"
                    value={draft.scroll ?? 'none'}
                    onChange={(value) => onUpdateDraft('scroll', value as NodeDraft['scroll'])}
                    options={[
                      { label: '不单独滚动', value: 'none' },
                      draft.alias === 'core.row'
                        ? { label: '横向滑动', value: 'x' }
                        : { label: '纵向滚动', value: 'y' },
                    ]}
                  />
                ) : null}
              </>
            )}
          </Box>
          {!isAbsolute && (
            <Box as="details" className={styles.advancedLayout}>
              <Box as="summary">尺寸限制与对齐</Box>
              <Box className={styles.formGrid}>
                <TextInputField
                  label="最小宽度"
                  value={draft.minWidth}
                  onChange={(value) => onUpdateDraft('minWidth', value)}
                />
                <TextInputField
                  label="最小高度"
                  value={draft.minHeight}
                  onChange={(value) => onUpdateDraft('minHeight', value)}
                />
                <TextInputField
                  label="最大宽度"
                  value={draft.maxWidth}
                  onChange={(value) => onUpdateDraft('maxWidth', value)}
                />
                <TextInputField
                  label="最大高度"
                  value={draft.maxHeight}
                  onChange={(value) => onUpdateDraft('maxHeight', value)}
                />
                <SelectField
                  label="交叉轴对齐"
                  value={draft.alignSelf}
                  onChange={(value) => onUpdateDraft('alignSelf', value)}
                  options={alignOptions}
                />
                <SelectField
                  label="行内对齐"
                  value={draft.justifySelf}
                  onChange={(value) => onUpdateDraft('justifySelf', value)}
                  options={alignOptions}
                />
              </Box>
            </Box>
          )}
        </Box>

        {isAbsolute && (
          <Box as="section" className={styles.dialogSection}>
            <Heading as="h4" size="xs" variant="primary" weight="bold">
              {themeLayoutBuilderContent.dialog.absoluteSectionTitle}
            </Heading>
            <Box className={styles.formGrid}>
              <SelectField
                label="单位"
                value={draft.frameUnit}
                onChange={(value) => onUpdateDraft('frameUnit', value as NodeDraft['frameUnit'])}
                options={[
                  { label: 'px', value: 'px' },
                  { label: '%', value: '%' },
                ]}
              />
              {[
                ['层级', 'frameZIndex'],
                ['X 坐标', 'frameX'],
                ['Y 坐标', 'frameY'],
                ['距左', 'frameLeft'],
                ['距上', 'frameTop'],
                ['距右', 'frameRight'],
                ['距下', 'frameBottom'],
                ['宽度', 'frameWidth'],
                ['高度', 'frameHeight'],
              ].map(([label, key]) => (
                <TextInputField
                  key={key}
                  label={label}
                  value={draft[key as keyof NodeDraft] as string}
                  onChange={(value) => onUpdateDraft(key as keyof NodeDraft, value)}
                />
              ))}
            </Box>
          </Box>
        )}
      </Box>
      {dialogError ? (
        <Box role="alert" className={styles.error}>
          <Text size="sm" variant="danger" weight="bold">
            {dialogError}
          </Text>
        </Box>
      ) : null}

      <Box className={styles.dialogActions}>
        <Button type="button" onClick={onClose} size="sm" variant="secondary">
          {themeLayoutBuilderContent.dialog.cancel}
        </Button>
        <Button type="button" onClick={onSave} size="sm" variant="primary">
          {themeLayoutBuilderContent.dialog.save}
        </Button>
      </Box>
    </Box>
  );
}
