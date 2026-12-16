import { getReactorMeta } from '../../catalog'
import type { ReactorData } from '../../types'
import { content } from './content'
import { controls } from './controls'
import { physics } from './physics'

export const pwr: ReactorData = { meta: getReactorMeta('pwr'), physics, controls, content }
