import React, { useEffect, useState } from 'react'
import { motion, Variants } from 'framer-motion'
import { CalendarDays } from 'lucide-react'
import News from '../models/News'
import NewsRepository from '../repositories/NewsRepository'
import ImageRespository from '../repositories/ImageRepository'

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

const cardItem: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE } },
}

const fmtDate = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })

/** Cada cuánto se comprueba si hay cambios en las noticias. */
const REFRESH_MS = 30_000

/** Textos más largos que esto se recortan con «Leer más». */
const LONG_BODY = 260

const NewsCard = ({ news, featured, reduced }: { news: News; featured: boolean; reduced: boolean }) => {
  const [expanded, setExpanded] = useState(false)
  const long = news.body.length > LONG_BODY
  return (
    <motion.article
      className={`news-card ${featured ? 'is-featured' : ''} ${news.image ? '' : 'no-image'}`}
      variants={cardItem}
      initial={reduced ? false : 'hidden'}
      whileInView="show"
      viewport={{ once: true, amount: 0.2 }}
    >
      {news.image && (
        <div className="news-card-media">
          <img
            src={ImageRespository.url(news.image, featured ? 1024 : 640)}
            alt=""
            loading="lazy"
            onError={(e) => { e.currentTarget.parentElement?.remove() }}
          />
        </div>
      )}
      <div className="news-card-body">
        {news.createdAt && (
          <time className="news-card-date" dateTime={news.createdAt}>
            <CalendarDays size={14} strokeWidth={1.9} aria-hidden="true" />
            {fmtDate.format(new Date(news.createdAt))}
          </time>
        )}
        <h3>{news.title}</h3>
        <p className={`news-card-text ${long && !expanded ? 'is-clamped' : ''}`}>{news.body}</p>
        {long && (
          <button type="button" className="news-card-more" onClick={() => setExpanded(v => !v)} aria-expanded={expanded}>
            {expanded ? 'Leer menos' : 'Leer más'}
          </button>
        )}
      </div>
    </motion.article>
  )
}

/**
 * Noticias de la web pública, en el orden del panel. Si no hay ninguna publicada (o la API no responde), la
 * sección no se pinta: la página sigue igual que antes.
 */
const NewsSection = ({ reduced }: { reduced: boolean }) => {
  const [news, setNews] = useState<News[]>([])

  // Se actualiza sola: cada 30 s mientras la pestaña está visible y al volver a ella.
  // Solo repinta si algo ha cambiado (orden, texto, foto...), para no repetir animaciones.
  useEffect(() => {
    let alive = true
    let last = ''
    const refresh = () => {
      if (document.visibilityState === 'hidden') return
      NewsRepository.getPublished()
        .then(list => {
          if (!alive || !Array.isArray(list)) return
          const key = JSON.stringify(list)
          if (key !== last) {
            last = key
            setNews(list)
          }
        })
        .catch(() => undefined)
    }
    refresh()
    const timer = window.setInterval(refresh, REFRESH_MS)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      alive = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  if (news.length === 0) {
    return null
  }

  return (
    <section id="noticias" className="home-news" aria-labelledby="noticias-title">
      <motion.div
        className="home-section-head"
        variants={cardItem}
        initial={reduced ? false : 'hidden'}
        whileInView="show"
        viewport={{ once: true, amount: 0.6 }}
      >
        <h2 id="noticias-title">Noticias</h2>
        <small>{news.length === 1 ? '1 noticia' : `${news.length} noticias`}</small>
      </motion.div>
      <div className="news-grid">
        {news.map((n, i) => (
          <NewsCard key={n.id} news={n} featured={i === 0} reduced={reduced} />
        ))}
      </div>
    </section>
  )
}

export default NewsSection
