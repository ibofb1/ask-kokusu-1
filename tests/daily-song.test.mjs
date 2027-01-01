import test from 'node:test'
import assert from 'node:assert/strict'
import {songs, istanbulDay, songForDay} from '../src/lib/dailySong.js'

test('100 unique songs with artist and title in each Spotify search', () => {
  assert.equal(songs.length, 100)
  assert.equal(new Set(songs.map(s=>s.title)).size, 100)
  for (const {url,artist,title} of songs) {
    assert.ok(artist && title)
    assert.equal(decodeURIComponent(url), 'https://open.spotify.com/search/' + artist + ' ' + title)
  }
})
test('same selection across devices until Istanbul midnight', () => {
  const before = istanbulDay(Date.parse('2026-12-31T20:59:59.999Z'))
  const midnight = istanbulDay(Date.parse('2027-01-01T00:00:00+03:00'))
  assert.equal(before+1, midnight)
  assert.notEqual(songForDay(before), songForDay(midnight))
  assert.equal(songForDay(midnight),songForDay(istanbulDay(Date.parse('2027-01-01T12:00:00-05:00'))))
})
test('each cycle is a permutation, including no consecutive repeats at boundaries', () => {
  for(let start=20000;start<30000;start+=100) {
    const order = Array.from({length:100},(_,i)=>songForDay(start+i))
    assert.equal(new Set(order).size,100)
    assert.notEqual(order[99],songForDay(start+100))
  }
})
