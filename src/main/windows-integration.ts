import { app, nativeImage, shell } from 'electron'
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { LauncherPage, LauncherSettings } from '../shared/types'

export const appId = 'com.pawbis.launcher'
export const executable = (): string => process.env.PORTABLE_EXECUTABLE_FILE || process.execPath
const pages: Array<{ page: LauncherPage; label: string }> = [
  { page: 'home', label: 'Ana Sayfa' }, { page: 'gallery', label: 'Ekran görüntüleri' },
  { page: 'profiles', label: 'Profillerim' }, { page: 'versions', label: 'Sürümler' },
  { page: 'servers', label: 'Sunucular' }, { page: 'worlds', label: 'Dünyalar' },
  { page: 'downloads', label: 'İndirmeler' }, { page: 'settings', label: 'Ayarlar' }
]
export const navigationItems: Array<{ page: LauncherPage; label: string }> = [
  { page: 'home', label: 'Ana Sayfa' }, { page: 'versions', label: 'Sürümler' },
  { page: 'profiles', label: 'Profillerim' }, { page: 'mods', label: 'Modlar' },
  { page: 'downloads', label: 'İndirmeler' }, { page: 'settings', label: 'Ayarlar' }
]
export function navigationArgument(args: string[]): LauncherPage | null {
  const value = args.find(arg => arg.startsWith('--open-page='))?.slice(12)
  return [...pages, ...navigationItems].find(item => item.page === value)?.page ?? null
}

// Shell shortcuts and jump lists outlive portable extraction directories.
export function persistentIcon(): string {
  const source = app.isPackaged ? join(process.resourcesPath, 'icon.ico') : join(app.getAppPath(), 'build/icon.ico')
  const directory = join(app.getPath('userData'), 'windows')
  const target = join(directory, 'launcher.ico')
  mkdirSync(directory, { recursive: true })
  if (!existsSync(target) || !readFileSync(source).equals(readFileSync(target))) copyFileSync(source, target)
  return target
}

export function persistentWindowIcon(): string {
  const source = app.isPackaged ? join(process.resourcesPath, 'icon.png') : join(app.getAppPath(), 'build/icon.png')
  const directory = join(app.getPath('userData'), 'windows')
  const target = join(directory, 'launcher.png')
  mkdirSync(directory, { recursive: true })
  if (!existsSync(target) || !readFileSync(source).equals(readFileSync(target))) copyFileSync(source, target)
  return target
}

export function configureWindows(_language: LauncherSettings['language']): void {
  if (process.platform !== 'win32' || !app.isPackaged || process.env.PAWBIS_UPDATE_QA_ROOT) return
  const target = executable(), icon = persistentIcon()
  const details = { target, args: '', cwd: dirname(target), description: 'Pawbis Launcher', icon, iconIndex: 0, appUserModelId: appId }
  const programs = join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs')
  mkdirSync(programs, { recursive: true })
  if (!shell.writeShortcutLink(join(programs, 'Pawbis.lnk'), 'create', details)) throw new Error('Windows uygulama kısayolu oluşturulamadı.')
  // Do not create or alter pinned taskbar items; the explicit Pawbis shortcut above is sufficient.
  if (!app.setUserTasks([])) throw new Error('Windows görev çubuğu kısayolları güncellenemedi.')
}

export function menuIcon() { return nativeImage.createFromPath(persistentWindowIcon()).resize({ width: 16, height: 16 }) }
