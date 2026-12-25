import { type ComponentPropsWithoutRef, type ReactNode, useState } from 'react'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { RollingNumber } from '../stat/rolling-number'
import { SegmentedControl } from '../toggle'
import { Wire } from '../wire'
import './pricing.css'

export interface PricingPeriod {
  value: string
  /** On the switch, such as "Monthly". */
  label: string
  /** Under a price that is different in each period, such as "a month". */
  per?: string | undefined
}

/** An amount, or words when there is none, such as "Ask us". */
export type PlanPrice = number | string

export interface Plan {
  name: string
  summary?: ReactNode
  /** One for always, or one for each period by its `value`. */
  price: PlanPrice | Readonly<Record<string, PlanPrice>>
  /** What is in it. */
  includes?: readonly ReactNode[] | undefined
  /** Usually a Button or a link. */
  action?: ReactNode
  recommended?: boolean | undefined
}

export interface PricingProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className'> {
  className?: string | undefined
  /** What there is to buy, from small to large. */
  plans: readonly Plan[]
  /** A code such as `EUR`. */
  currency: string
  /** How prices are written. As on the rest of the page when left out. */
  locale?: string | undefined
  /** With two or more there is a switch. */
  periods?: readonly PricingPeriod[] | undefined
  /** The chosen period, when the page keeps it. */
  period?: string | undefined
  defaultPeriod?: string | undefined
  onPeriodChange?: ((period: string) => void) | undefined
  headingLevel?: 2 | 3 | 4 | undefined
  periodLabel?: string | undefined
  recommendedLabel?: string | undefined
}

const WIRE = { taper: false, swell: 0.6 } as const

/** Cents only where there are any. */
const formatOf = (price: number, currency: string): Intl.NumberFormatOptions => ({
  style: 'currency',
  currency,
  ...(Number.isInteger(price) ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}),
})

export function Pricing({
  className,
  plans,
  currency,
  locale: asked,
  periods = [],
  period: controlled,
  defaultPeriod,
  onPeriodChange,
  headingLevel = 3,
  periodLabel = 'Pay',
  recommendedLabel = 'recommended',
  ...rest
}: PricingProps) {
  const locale = useLocale(asked)
  const [own, setOwn] = useState(defaultPeriod)
  const wanted = controlled ?? own
  const period = periods.find(({ value }) => value === wanted) ?? periods[0]
  const Heading = `h${headingLevel}` as const

  const priceIn = ({ price }: Plan, when: PricingPeriod | undefined) =>
    typeof price === 'object' ? (when ? price[when.value] : undefined) : price
  const write = (price: PlanPrice | undefined) =>
    typeof price === 'number'
      ? new Intl.NumberFormat(locale, formatOf(price, currency)).format(price)
      : price

  return (
    <div {...rest} className={className ? `dw-pricing ${className}` : 'dw-pricing'}>
      {period && periods.length > 1 ? (
        <SegmentedControl
          className="dw-pricing-periods"
          label={periodLabel}
          options={periods.map(({ value, label }) => ({ value, label }))}
          value={period.value}
          onValueChange={(next) => {
            setOwn(next)
            onPeriodChange?.(next)
          }}
        />
      ) : null}
      <ul className="dw-pricing-plans">
        {plans.map((plan) => {
          const { name, summary, includes = [], action, recommended = false } = plan
          const price = priceIn(plan, period)
          const varies = typeof plan.price === 'object'
          return (
            <li key={name} className="dw-plan">
              <div className="dw-plan-head">
                <Wire
                  className="dw-plan-wire"
                  signal={recommended ? 'lit' : 'idle'}
                  options={WIRE}
                />
                <Heading className="dw-plan-name">
                  {name}
                  {recommended ? (
                    <span className="dw-plan-recommended"> {recommendedLabel}</span>
                  ) : null}
                </Heading>
                {summary ? <div className="dw-plan-summary">{summary}</div> : null}
              </div>
              <div>
                <div className="dw-plan-price">
                  {typeof price === 'number' ? (
                    <RollingNumber
                      value={price}
                      format={formatOf(price, currency)}
                      locale={locale}
                    />
                  ) : (
                    price
                  )}
                </div>
                {/* All of them in one place, so that a longer one does not push anything down. */}
                {periods.some(({ per }) => per) ? (
                  <div className="dw-plan-per">
                    {periods.map(({ value, per }) => (
                      <span
                        key={value}
                        aria-hidden={value !== period?.value || undefined}
                        data-hidden={
                          value !== period?.value ||
                          !varies ||
                          typeof price !== 'number' ||
                          undefined
                        }
                      >
                        {per}
                      </span>
                    ))}
                  </div>
                ) : null}
                {varies && periods.length > 1 ? (
                  // The switch is dead without scripts, so the other prices are written out.
                  <noscript>
                    {periods
                      .filter(({ value }) => value !== period?.value)
                      .map((other) => (
                        <div key={other.value} className="dw-plan-per">
                          {write(priceIn(plan, other))} {other.per ?? other.label}
                        </div>
                      ))}
                  </noscript>
                ) : null}
              </div>
              <div className="dw-plan-action">{action}</div>
              <ul className="dw-plan-includes">
                {includes.map((one, i) => (
                  <li key={typeof one === 'string' ? one : i}>
                    <Icon name="check" />
                    <span>{one}</span>
                  </li>
                ))}
              </ul>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
