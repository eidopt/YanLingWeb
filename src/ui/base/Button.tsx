import styles from './Button.module.css';
import { cx } from 'base/classname';
import type { ComponentPropsWithRef, ReactNode } from 'react';

export type ButtonVariant =
  | 'embedded'
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'danger'
  | 'danger-soft'
  | 'inverse-ghost'
  | 'inverse-primary'
  | 'neutral'
  | 'tab'
  | 'tab-active'
  | 'icon'
  | 'icon-inverse'
  | 'floating'
  | 'link'
  | 'user'
  | 'ghost-light'
  | 'gradient-border';

export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'icon-sm' | 'icon-md' | 'fab';

export type ButtonProps = Omit<ComponentPropsWithRef<'button'>, 'color'> & {
  children?: ReactNode;
  fullWidth?: boolean;
  leadingIcon?: ReactNode;
  loading?: boolean;
  size?: ButtonSize;
  trailingIcon?: ReactNode;
  variant?: ButtonVariant;
};

export function Button({
  children,
  className,
  fullWidth = false,
  leadingIcon,
  loading = false,
  size = 'md',
  trailingIcon,
  type = 'button',
  variant = 'primary',
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      data-full-width={fullWidth ? true : undefined}
      data-loading={loading ? true : undefined}
      data-size={size}
      data-variant={variant}
      className={cx(variant === 'embedded' ? styles.embedded : styles.button, className)}
      disabled={props.disabled ?? loading}
    >
      {leadingIcon && <span className={styles.buttonIcon}>{leadingIcon}</span>}
      {children}
      {trailingIcon && <span className={styles.buttonIcon}>{trailingIcon}</span>}
    </button>
  );
}

export interface IconButtonProps extends Omit<ButtonProps, 'aria-label' | 'children'> {
  icon: ReactNode;
  label: string;
}

export function IconButton({ icon, label, size = 'icon-md', variant = 'icon', ...props }: IconButtonProps) {
  return (
    <Button {...props} aria-label={label} size={size} variant={variant}>
      {icon}
    </Button>
  );
}
