-- Pandoc filter for tools/import_book.py in the core. It runs on one chapter that
-- Asciidoctor has rendered to DocBook, and shapes it for a Starlight page:
--
--   * drops the chapter's own level-1 heading (the page title comes from the
--     front matter) and turns any other level-1 heading into a level 2
--   * writes admonitions and sidebars as Starlight asides (:::note[Title])
--   * keeps every explicit AsciiDoc anchor reachable by adding an <a id>
--     before a heading whose site slug differs from the anchor
--   * points cross references at the chapter page that holds the anchor
--   * points images at the book's figures under public/
--   * writes a titled listing as a code block with Expressive Code's title
--
-- Settings arrive as metadata: fm_anchors (a JSON file mapping an anchor to
-- its page path and whether it is that page's top), fm_page (this page's
-- path) and fm_figures (the URL folder that holds the book's figures).

local anchors = {}
local page = ''
local figures = ''
local dropped_title = false

local function raw(text)
  return pandoc.RawBlock('markdown', text)
end

-- github-slugger's rule, which Starlight uses for heading ids: lowercase,
-- drop most punctuation, spaces become hyphens.
local function site_slug(text)
  local s = pandoc.text.lower(text)
  s = s:gsub("[%c%%!\"#$&'()*+,./:;<=>?@%[\\%]^`{|}~\226\128\153\226\128\156\226\128\157]", '')
  s = s:gsub(' ', '-')
  return s
end

local ASIDES = {
  note = { 'note', nil },
  tip = { 'tip', nil },
  important = { 'caution', 'Important' },
  caution = { 'caution', nil },
  warning = { 'danger', 'Warning' },
  sidebar = { 'note', nil },
}

function Meta(meta)
  if meta.fm_anchors then
    local path = pandoc.utils.stringify(meta.fm_anchors)
    local f = io.open(path, 'r')
    if f then
      anchors = pandoc.json.decode(f:read('a'), false)
      f:close()
    end
  end
  page = meta.fm_page and pandoc.utils.stringify(meta.fm_page) or ''
  figures = meta.fm_figures and pandoc.utils.stringify(meta.fm_figures) or ''
end

local function title_of(div)
  local first = div.content[1]
  if first and first.t == 'Div' and first.classes:includes('title') then
    local text = pandoc.utils.stringify(first)
    table.remove(div.content, 1)
    if text ~= '' then return text end
  end
  return nil
end

local function aside(div)
  for name, spec in pairs(ASIDES) do
    if div.classes:includes(name) then
      local title = title_of(div) or spec[2]
      local open = ':::' .. spec[1] .. (title and ('[' .. title:gsub('[%[%]]', '') .. ']') or '')
      local out = { raw(open) }
      for _, b in ipairs(div.content) do table.insert(out, b) end
      table.insert(out, raw(':::'))
      return out
    end
  end
  return nil
end

local function titled_listing(div)
  if not div.classes:includes('formalpara') then return nil end
  local title = title_of(div)
  local code = div.content[1]
  if title and code and code.t == 'CodeBlock' and #div.content == 1 then
    local lang = code.classes[1] or 'text'
    local fence = '```'
    while code.text:find(fence, 1, true) do fence = fence .. '`' end
    return raw(fence .. lang .. ' title="' .. title:gsub('"', "'") .. '"\n' .. code.text .. '\n' .. fence)
  end
  -- A titled block that is not a single listing keeps its title as a bold line.
  local out = {}
  if title then table.insert(out, pandoc.Para({ pandoc.Strong(pandoc.Str(title)) })) end
  for _, b in ipairs(div.content) do table.insert(out, b) end
  return out
end

function Div(div)
  return aside(div) or titled_listing(div)
end

function Header(h)
  if h.level == 1 and not dropped_title then
    dropped_title = true
    return {}
  end
  if h.level == 1 then h.level = 2 end
  local id = h.identifier
  h.identifier = ''
  local known = anchors[id]
  local wanted = id:sub(1, 1) ~= '_' or (known and known.ref)
  if id ~= '' and wanted and site_slug(pandoc.utils.stringify(h.content)) ~= id then
    return { raw('<a id="' .. id .. '"></a>'), h }
  end
  return h
end

function Link(link)
  local target = link.target
  if target:sub(1, 1) ~= '#' then return nil end
  local id = target:sub(2)
  local where = anchors[id]
  if not where then
    io.stderr:write('unresolved cross reference: #' .. id .. '\n')
    return nil
  end
  if where.top then
    link.target = where.page
  elseif where.page == page then
    link.target = '#' .. id
  else
    link.target = where.page .. '#' .. id
  end
  return link
end

local function figure_src(src)
  if src:match('^%a+:') or src:sub(1, 1) == '/' then return src end
  src = src:gsub('^figures/', '')
  return figures .. '/' .. src
end

function Image(img)
  img.src = figure_src(img.src)
  return img
end

-- A figure becomes the site's figure markup, with its caption under it.
function Figure(fig)
  local img
  fig:walk({ Image = function(i) img = i end })
  if not img then return nil end
  local alt = pandoc.utils.stringify(img.caption):gsub('"', '&quot;')
  local caption = pandoc.utils.stringify(fig.caption.long or {})
  local html = '<figure class="fm-fig">\n  <img src="' .. figure_src(img.src) .. '" alt="' .. alt .. '" loading="lazy" />\n'
  if caption ~= '' then html = html .. '  <figcaption>' .. caption .. '</figcaption>\n' end
  return pandoc.RawBlock('html', html .. '</figure>')
end

return {
  { Meta = Meta },
  { Div = Div, Header = Header, Link = Link, Figure = Figure },
  { Image = Image },
}
