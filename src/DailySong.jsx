import React, {memo} from 'react'
import {Heart, Play} from 'lucide-react'
import {songForDay} from './lib/dailySong'
import './dailySong.css'

export default memo(function DailySong({day,earn}) {
  const {artist, title, url} = songForDay(day)
  return <section className="daily-song" aria-label="Günün şarkısı">
    <span className="song-disc" aria-hidden="true"><Heart size={23} fill="currentColor" /></span>
    <div className="song-info">
      <small>Günün şarkısı</small>
      <strong>{title}</strong>
      <span>{artist}</span>
    </div>
    <a className="song-play" href={url} onClick={()=>earn('song')} rel="noreferrer" aria-label={title + ' için Spotify’ı aç'}>
      <Play size={15} fill="currentColor" aria-hidden="true"/> Çal
    </a>
  </section>
})
