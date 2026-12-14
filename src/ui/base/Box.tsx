import type { SystemElementProps } from './shared';
import styles from './System.module.css';
import { cx } from 'base/classname';
import { createElement, type FormEventHandler } from 'react';

type BoxElement =
  | 'p'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'strong'
  | 'em'
  | 'label'
  | 'details'
  | 'dialog'
  | 'summary'
  | 'i'
  | 'small'
  | 'li'
  | 'ul'
  | 'ol'
  | 'figure'
  | 'figcaption'
  | 'table'
  | 'thead'
  | 'tbody'
  | 'th'
  | 'tr'
  | 'td'
  | 'article'
  | 'aside'
  | 'dd'
  | 'div'
  | 'dl'
  | 'dt'
  | 'footer'
  | 'form'
  | 'header'
  | 'main'
  | 'nav'
  | 'section'
  | 'span';

export type BoxProps<TElement extends BoxElement = 'div'> = SystemElementProps<TElement> & {
  inert?: boolean;
  onCancel?: TElement extends 'dialog' ? () => void : never;
  open?: TElement extends 'details' ? boolean : never;
  onSubmit?: FormEventHandler<HTMLFormElement>;
};

export function Box<TElement extends BoxElement = 'div'>({ as, children, className, ...props }: BoxProps<TElement>) {
  return createElement(
    as ?? 'div',
    {
      ...props,
      className: cx(styles.box, className),
    },
    children,
  );
}
