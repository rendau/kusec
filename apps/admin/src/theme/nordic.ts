import type { GlobalThemeOverrides } from 'naive-ui'

/**
 * Nordic Night (dark) and Nordic Slate (light) Naive UI theme overrides.
 * Mirrors the `--k-*` custom properties defined in `assets/styles/main.css`
 * so native Naive UI widgets (modals, drawers, tables, selects, popovers)
 * sit seamlessly on the custom Nordic surfaces.
 */

export const nordicDarkOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: '#27a866',
    primaryColorHover: '#34bd77',
    primaryColorPressed: '#1f8f55',
    primaryColorSuppl: '#27a866',
    infoColor: '#75aef8',
    infoColorHover: '#8dc0ff',
    infoColorPressed: '#5896e8',
    successColor: '#4fd68f',
    warningColor: '#ebb054',
    errorColor: '#f07b7b',
    bodyColor: '#252f3e',
    cardColor: '#2c3748',
    modalColor: '#2c3748',
    popoverColor: '#2c3748',
    tableColor: '#2c3748',
    tableColorStriped: '#263040',
    tableColorHover: 'rgba(210, 226, 248, 0.055)',
    inputColor: '#222b39',
    inputColorDisabled: '#202937',
    actionColor: '#263040',
    hoverColor: 'rgba(210, 226, 248, 0.065)',
    borderColor: 'rgba(210, 226, 248, 0.12)',
    dividerColor: 'rgba(210, 226, 248, 0.11)',
    textColorBase: '#e6edf5',
    textColor1: '#e6edf5',
    textColor2: '#c1cede',
    textColor3: '#889bb5',
    placeholderColor: '#7c8fa8',
    codeColor: '#1e2634',
    borderRadius: '7px',
    borderRadiusSmall: '5px',
  },
  Layout: {
    color: '#252f3e',
    siderColor: '#202937',
    headerColor: '#2c3748',
    siderBorderColor: 'rgba(210, 226, 248, 0.11)',
    headerBorderColor: 'rgba(210, 226, 248, 0.11)',
  },
  Card: {
    color: '#2c3748',
    colorModal: '#2c3748',
    borderColor: 'rgba(210, 226, 248, 0.11)',
    borderRadius: '10px',
  },
  Drawer: {
    color: '#263040',
  },
  DataTable: {
    thColor: '#263040',
    tdColor: '#2c3748',
    tdColorHover: 'rgba(210, 226, 248, 0.05)',
    borderColor: 'rgba(210, 226, 248, 0.1)',
    thTextColor: '#8fa3bd',
  },
  Tag: {
    borderRadius: '999px',
  },
}

export const nordicLightOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: '#138a4b',
    primaryColorHover: '#17a359',
    primaryColorPressed: '#0f723d',
    primaryColorSuppl: '#138a4b',
    infoColor: '#1d4ed8',
    infoColorHover: '#2563eb',
    infoColorPressed: '#1e40af',
    successColor: '#138a4b',
    warningColor: '#b4690e',
    errorColor: '#b91c1c',
    bodyColor: '#e9eef5',
    cardColor: '#f5f7fb',
    modalColor: '#f5f7fb',
    popoverColor: '#f5f7fb',
    tableColor: '#f5f7fb',
    tableColorStriped: '#eef2f8',
    tableColorHover: 'rgba(15, 23, 42, 0.045)',
    inputColor: '#f9fafc',
    inputColorDisabled: '#e4eaf3',
    actionColor: '#e4eaf3',
    hoverColor: 'rgba(15, 23, 42, 0.055)',
    borderColor: 'rgba(15, 23, 42, 0.13)',
    dividerColor: 'rgba(15, 23, 42, 0.11)',
    textColorBase: '#141c27',
    textColor1: '#141c27',
    textColor2: '#374357',
    textColor3: '#64748b',
    placeholderColor: '#7b8aa1',
    codeColor: '#dae2ee',
    borderRadius: '7px',
    borderRadiusSmall: '5px',
  },
  Layout: {
    color: '#e9eef5',
    siderColor: '#dfe5ee',
    headerColor: '#f5f7fb',
    siderBorderColor: 'rgba(15, 23, 42, 0.12)',
    headerBorderColor: 'rgba(15, 23, 42, 0.12)',
  },
  Card: {
    color: '#f5f7fb',
    colorModal: '#f5f7fb',
    borderColor: 'rgba(15, 23, 42, 0.12)',
    borderRadius: '10px',
  },
  Drawer: {
    color: '#eef2f8',
  },
  DataTable: {
    thColor: '#e4eaf3',
    tdColor: '#f5f7fb',
    tdColorHover: 'rgba(15, 23, 42, 0.04)',
    borderColor: 'rgba(15, 23, 42, 0.1)',
    thTextColor: '#52627a',
  },
  Tag: {
    borderRadius: '999px',
  },
}
