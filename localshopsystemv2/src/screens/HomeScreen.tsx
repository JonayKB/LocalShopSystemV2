import React from 'react'
import { Link } from 'react-router-dom'
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  Variants,
} from 'framer-motion'
import { ArrowDown, ExternalLink, Lock, Mail, MapPin, Phone } from 'lucide-react'
import NewsSection from '../components/NewsSection'
import ImageRespository from '../repositories/ImageRepository'
import { SectionLine, SiteSection } from '../models/Site'
import { sectionIcon } from '../utils/sectionIcons'
import { DEFAULT_SITE } from '../utils/siteDefaults'
import { usePublicSite } from '../utils/usePublicSite'
import '../styles/home.css'

type Props = {}

// Nombre del negocio
const BUSINESS_NAME = 'Kiosco Botanico'

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

/* ---------- Variantes de animación ---------- */
const heroVariants: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.11, delayChildren: 0.1 } },
}

const heroItem: Variants = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE } },
}

const rowVariants: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08 } },
}

const rowItem: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE } },
}

const lineDraw: Variants = {
  hidden: { scaleX: 0 },
  show: { scaleX: 1, transition: { duration: 0.9, ease: EASE } },
}

/* ---------- Ilustración vectorial: hoja botánica dibujada en línea ---------- */
const LEAF_PATHS = [
  'M200 50 C305 105 335 225 200 345 C65 225 95 105 200 50 Z', // contorno
  'M200 50 L200 425',                                         // nervio central y tallo
  'M200 120 C172 128 152 146 138 168',                        // nervios izquierda
  'M200 170 C168 180 144 202 130 230',
  'M200 225 C172 234 150 254 142 282',
  'M200 120 C228 128 248 146 262 168',                        // nervios derecha
  'M200 170 C232 180 256 202 270 230',
  'M200 225 C228 234 250 254 258 282',
]

const BotanicalMark = ({ reduced }: { reduced: boolean }) => (
  <svg viewBox="0 0 400 440" fill="none" role="img" aria-label="Ilustración de una hoja">
    <motion.circle
      cx="200"
      cy="215"
      r="190"
      stroke="var(--border-strong)"
      strokeWidth="1"
      initial={reduced ? false : { pathLength: 0, opacity: 0 }}
      animate={{ pathLength: 1, opacity: 1 }}
      transition={{ duration: 1.8, ease: EASE }}
    />
    <motion.g
      style={{ transformOrigin: '200px 425px' }}
      animate={reduced ? undefined : { rotate: [-1.4, 1.4, -1.4] }}
      transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
    >
      {/* Hoja principal */}
      {LEAF_PATHS.map((d, i) => (
        <motion.path
          key={`a-${i}`}
          d={d}
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={reduced ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.5, delay: 0.35 + i * 0.12, ease: EASE }}
        />
      ))}
      {/* Hoja secundaria, más pequeña */}
      <g transform="translate(200 395) rotate(42) scale(0.42) translate(-200 -345)" opacity="0.7">
        {LEAF_PATHS.map((d, i) => (
          <motion.path
            key={`b-${i}`}
            d={d}
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            initial={reduced ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.3, delay: 1.1 + i * 0.1, ease: EASE }}
          />
        ))}
      </g>
    </motion.g>
  </svg>
)

const isWeb = (link: string) => /^https?:/i.test(link)

/** Las webs se abren en otra pestaña; correo y teléfono, en su aplicación. */
const linkProps = (link: string) => ({
  href: link,
  ...(isWeb(link) ? { target: '_blank', rel: 'noopener noreferrer' } : {}),
})

const LineText = ({ line }: { line: SectionLine }) => {
  if (!line.link) return <>{line.text}</>
  const Icon = isWeb(line.link) ? ExternalLink : /^tel:/i.test(line.link) ? Phone : Mail
  return (
    <a {...linkProps(line.link)}>
      <Icon size={15} strokeWidth={1.9} aria-hidden="true" />
      {line.text}
    </a>
  )
}

/** Fotos de una sección: una sola va grande; varias, en cuadrícula. Solo se pulsan las que llevan enlace. */
const SectionPhotos = ({ section }: { section: SiteSection }) => (
  <div className={`home-photos ${section.images.length === 1 ? 'is-single' : ''}`}>
    {section.images.map(image => {
      const photo = (
        <img
          src={ImageRespository.url(image.name, section.images.length === 1 ? 1024 : 640)}
          alt={image.caption ?? ''}
          loading="lazy"
          onError={(e) => { e.currentTarget.closest('figure')?.classList.add('is-broken') }}
        />
      )
      return (
        <figure key={image.name}>
          {image.link ? (
            <a {...linkProps(image.link)} aria-label={image.caption || section.title}>{photo}</a>
          ) : photo}
          {image.caption && <figcaption>{image.caption}</figcaption>}
        </figure>
      )
    })}
  </div>
)

const HomeScreen = (props: Props) => {
  const site = usePublicSite()
  // En la primera visita el hueco se reserva con los textos de partida, sin enseñarlos.
  const header = (site ?? DEFAULT_SITE).header
  const pending = site ? undefined : { visibility: 'hidden' as const }
  const sections = site?.sections ?? []
  const reduced = !!useReducedMotion()

  // Barra de progreso de lectura (fina y sólida)
  const { scrollYProgress } = useScroll()
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30, restDelta: 0.001 })

  // Con "reducir movimiento" los elementos se muestran directamente
  const hidden = reduced ? false : 'hidden'

  return (
    <div className="home theme-light">
      <motion.div className="home-progress" style={{ scaleX: progress }} />

      <motion.header
        className="home-header"
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6 }}
      >
        <div className="home-wrap">
          <div className="home-brand">
            <img src="/favicon.ico" alt={`Logo ${BUSINESS_NAME}`} />
            <span>{BUSINESS_NAME}</span>
          </div>
          <Link to="admin/Home" className="home-admin-link">
            <Lock size={15} strokeWidth={2} aria-hidden="true" />
            Administración
          </Link>
        </div>
      </motion.header>

      <div className="home-wrap">
        <section className="home-hero">
          <motion.div variants={heroVariants} initial={hidden} animate="show">

            <motion.h1 className="home-title" variants={heroItem}>
              {BUSINESS_NAME}
            </motion.h1>

            <motion.p className="home-subtitle" variants={heroItem}>
              <span style={pending}>{header.subtitle}</span>
            </motion.p>

            <motion.span className="home-meta" variants={heroItem}>
              <MapPin size={17} strokeWidth={1.9} aria-hidden="true" />
              <span style={pending}>{header.location}</span>
            </motion.span>

            <motion.div className="home-actions" variants={heroItem}>
              <a href="#secciones" className="home-btn">
                Ver novedades
                <ArrowDown size={17} strokeWidth={2} aria-hidden="true" />
              </a>
            </motion.div>
          </motion.div>

          <div className="home-art">
            {header.image ? (
              <img src={ImageRespository.url(header.image, 1024)} alt="" />
            ) : (
              <BotanicalMark reduced={reduced} />
            )}
          </div>
        </section>

        <NewsSection reduced={reduced} />

        <motion.div
          id="secciones"
          className="home-section-head"
          initial={hidden}
          whileInView="show"
          viewport={{ once: true, amount: 0.6 }}
          variants={rowItem}
        >
          <h2>{header.sectionsTitle}</h2>
          {sections.length > 0 && <small>{sections.length === 1 ? '1 sección' : `${sections.length} secciones`}</small>}
        </motion.div>

        <ol className="home-list">
          {sections.map((section, index) => {
            const Icon = sectionIcon(section.icon)
            return (
              <motion.li
                key={section.id ?? section.title}
                className="home-row"
                variants={rowVariants}
                initial={hidden}
                whileInView="show"
                viewport={{ once: true, amount: 0.25 }}
              >
                <motion.span className="home-row-line" variants={lineDraw} aria-hidden="true" />

                <motion.span className="home-row-index" variants={rowItem}>
                  {String(index + 1).padStart(2, '0')}
                </motion.span>

                <motion.div className="home-row-title" variants={rowItem}>
                  <span className="home-row-icon" aria-hidden="true">
                    <Icon size={22} strokeWidth={1.7} />
                  </span>
                  <div>
                    <h3>{section.title}</h3>
                    {section.tag && <span className="home-tag">{section.tag}</span>}
                  </div>
                </motion.div>

                <motion.div className="home-row-body" variants={rowItem}>
                  {section.lines.map((line, i) => (
                    <p
                      key={i}
                      className={['home-line', line.style === 'HIGHLIGHT' ? 'is-new' : '', line.style === 'SUB' ? 'is-sub' : '']
                        .join(' ')
                        .trim()}
                    >
                      <LineText line={line} />
                    </p>
                  ))}
                  {section.note && <p className="home-note">{section.note}</p>}
                  {section.images.length > 0 && <SectionPhotos section={section} />}
                </motion.div>
              </motion.li>
            )
          })}
        </ol>
      </div>

      <footer className="home-footer">
        <div className="home-wrap">
          <span>
            © {new Date().getFullYear()} <strong>{BUSINESS_NAME}</strong>
          </span>
          <span>Puerto de la Cruz, Tenerife</span>
        </div>
      </footer>
    </div>
  )
}

export default HomeScreen
