/**
 * MUI 9 a retiré les « system props » (alignItems, gap…) des composants : ces
 * enveloppes fines les acceptent encore et les convertissent en `sx`.
 */
import type { CSSProperties } from 'react';
import { Stack as MuiStack, Typography as MuiTypography, type StackProps, type TypographyProps, type SxProps, type Theme } from '@mui/material';

type Layout = Pick<CSSProperties, 'alignItems' | 'justifyContent' | 'flexWrap'> & { gap?: number | string };

function mergeSx(extra: Record<string, unknown>, sx: SxProps<Theme> | undefined): SxProps<Theme> {
  const clean = Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== undefined));
  return [clean, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])] as SxProps<Theme>;
}

export function Stack({ alignItems, justifyContent, flexWrap, gap, sx, ...rest }: StackProps & Layout) {
  return <MuiStack {...rest} sx={mergeSx({ alignItems, justifyContent, flexWrap, gap }, sx)} />;
}

export function Typography({ fontWeight, sx, ...rest }: TypographyProps & { fontWeight?: number | string }) {
  return <MuiTypography {...rest} sx={mergeSx({ fontWeight }, sx)} />;
}
