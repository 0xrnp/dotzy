import { type ReactNode, useState } from 'react'
import {
  Button,
  ColorField,
  Dotzy,
  type Motion,
  Progress,
  SegmentedControl,
  Status,
  themeNames,
  useDotzy,
  useSavedTheme,
  Wire,
} from '../src'

const SIDES = ['light', 'dark'] as const

const Sample = ({ children }: { children?: ReactNode }) => (
  <>
    {children}
    <Wire signal="live" />
    <Status signal="done">finished</Status>
    <Status signal="strained">slow</Status>
    <Status signal="failed">broken</Status>
  </>
)

/** All schemes on both sides. Pressing one keeps it, as the picker in the header does. */
export function Gallery() {
  const { motion } = useDotzy()
  const { save } = useSavedTheme()
  return (
    <div className="www-themes">
      {themeNames.flatMap((theme) =>
        SIDES.map((mode) => (
          <Dotzy key={`${theme} ${mode}`} theme={theme} mode={mode} motion={motion}>
            <Sample>
              <Button onClick={() => save({ theme, mode })}>
                {theme.replace('-', ' ')}, {mode}
              </Button>
            </Sample>
          </Dotzy>
        )),
      )}
    </div>
  )
}

export function OwnColour() {
  const { motion } = useDotzy()
  const [accent, setAccent] = useState('#e0708a')
  return (
    <Dotzy className="www-try" mode="dark" motion={motion} colors={{ accent }}>
      <ColorField label="accent" value={accent} onValueChange={setAccent} />
      <Progress label="upload" value={64} />
      <Wire signal="live" />
      <Button>continue</Button>
    </Dotzy>
  )
}

const MOTIONS = (['lively', 'calm', 'off'] satisfies Motion[]).map((value) => ({
  value,
  label: value,
}))

export function Movement() {
  const [motion, setMotion] = useState<Motion>('lively')
  const { theme, mode } = useSavedTheme()
  return (
    <Dotzy className="www-try" theme={theme} mode={mode} motion={motion}>
      <SegmentedControl label="motion" options={MOTIONS} value={motion} onValueChange={setMotion} />
      <Status signal="live">works</Status>
      <Status signal="busy">loading</Status>
    </Dotzy>
  )
}
