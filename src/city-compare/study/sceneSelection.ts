import { harborView, skyViews, worldViews } from '../geoScene'
import type { Engine } from '../rendering/renderer'
import { cityRoute, cityViews, pressureRoute, puddleView, route, signReflectionView, streetViews } from '../route'

const namedViews = new Map([['harbor', harborView], ['sunset', skyViews[0]], ['moon', skyViews[1]], ['night', skyViews[2]]])

export function tourViews(geographic: boolean, engine: Engine) {
  const views = [route[0], ...cityViews, ...streetViews, puddleView, signReflectionView]
  if (geographic) views.push(harborView, ...skyViews)
  if (geographic && engine !== 'three') views.push(...worldViews)
  return views
}

export function selectInitialView(views: ReturnType<typeof tourViews>, geographic: boolean, requested: string | null, panorama: boolean, pressure: boolean) {
  const requestedView = namedViews.get(requested ?? '')
  if (geographic && requestedView) return views.indexOf(requestedView)
  return panorama && !pressure ? 1 : 0
}

export function selectRoute(pressure: boolean, panorama: boolean) {
  if (pressure) return pressureRoute
  return panorama ? cityRoute : route
}
