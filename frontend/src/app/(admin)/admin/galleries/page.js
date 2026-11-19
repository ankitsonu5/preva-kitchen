'use client';

import { useState, useEffect, useRef } from 'react';
import Shell from '@/components/admin/Shell';
import { LoadingSkeleton, PageHeader } from '@/components/admin/AdminUI';
import { useConfirm } from '@/components/admin/ConfirmDialog';
import { api } from '@/lib/admin-api';
import { Plus, GalleryHorizontalEnd, Edit, Trash2, Instagram } from 'lucide-react';

const INSTAGRAM_FEED_SLUG = 'instagram-feed';
const INSTAGRAM_FEED_SEED = [
  {
    url: '/instagram/Df2keLujLIo.jpg',
    caption: 'Make an ordinary evening a little indulgent. 🦞✨',
    permalink: 'https://www.instagram.com/prevakitchen/p/Df2keLujLIo/'
  },
  {
    url: '/instagram/Df2ica_DjrX.jpg',
    caption: 'A little lime. A full-flavored bite. 🌮',
    permalink: 'https://www.instagram.com/prevakitchen/p/Df2ica_DjrX/'
  },
  {
    url: '/instagram/DfsYD-9D9gD.jpg',
    caption: 'Golden on the outside. Melted perfection within. ✨',
    permalink: 'https://www.instagram.com/prevakitchen/p/DfsYD-9D9gD/'
  },
  {
    url: '/instagram/DfsPuZQD_ME.jpg',
    caption: 'Let the first bite do the talking. 🍴',
    permalink: 'https://www.instagram.com/prevakitchen/p/DfsPuZQD_ME/'
  },
  {
    url: '/instagram/DfpS36RB1U_.jpg',
    caption: 'Some cravings deserve your full attention.',
    permalink: 'https://www.instagram.com/prevakitchen/p/DfpS36RB1U_/'
  },
  {
    url: '/instagram/DfpRABshHSs.jpg',
    caption: 'PREVA Kitchen & Bar is hiring! We’re welcoming applicants for all roles, with day and evening shifts available.',
    permalink: 'https://www.instagram.com/prevakitchen/p/DfpRABshHSs/'
  }
];

export default function GalleriesManager() {
  const confirmAction = useConfirm();
  const [galleries, setGalleries] = useState([]);
  const [media, setMedia] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Modal toggles
  const [editorOpen, setEditorOpen] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [mediaPickerTarget, setMediaPickerTarget] = useState('cover'); // 'cover' or 'images'
  const [selectedMediaIds, setSelectedMediaIds] = useState([]);
  const draggedImageIndex = useRef(null);
  
  // Gallery Form State
  const [form, setForm] = useState({
    id: null,
    title: '',
    slug: '',
    description: '',
    coverImage: '',
    homeGallery: false,
    sortOrder: 0,
    status: 'DRAFT',
    images: [] // items: { url: '', altText: '', caption: '', sortOrder: 0 }
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const [gRes, mRes] = await Promise.all([
        api('/admin/galleries'),
        api('/admin/media')
      ]);
      if (gRes.ok) setGalleries(await gRes.json());
      if (mRes.ok) setMedia(await mRes.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const openNewEditor = () => {
    setForm({
      id: null,
      title: '',
      slug: '',
      description: '',
      coverImage: '',
      homeGallery: false,
      sortOrder: 0,
      status: 'DRAFT',
      images: []
    });
    setEditorOpen(true);
  };

  const openInstagramFeedEditor = () => {
    const feed = galleries.find((gallery) => gallery.slug === INSTAGRAM_FEED_SLUG);
    if (feed) {
      openEditEditor(feed);
      return;
    }

    setForm({
      id: null,
      title: 'Instagram Feed',
      slug: INSTAGRAM_FEED_SLUG,
      description: 'Admin-managed posts displayed in the homepage Instagram feed.',
      coverImage: '',
      homeGallery: false,
      sortOrder: 0,
      status: 'PUBLISHED',
      images: INSTAGRAM_FEED_SEED.map((image, index) => ({
        ...image,
        title: '',
        altText: image.caption,
        description: '',
        sortOrder: index,
        visible: true
      }))
    });
    setEditorOpen(true);
  };

  const openEditEditor = (g) => {
    setForm({
      id: g.id,
      title: g.title || '',
      slug: g.slug || '',
      description: g.description || '',
      coverImage: g.coverImage || '',
      homeGallery: g.homeGallery === true,
      sortOrder: g.sortOrder || 0,
      status: g.status || 'DRAFT',
      images: (g.images || []).map((image, index) => ({
        ...image,
        altText: image.altText || image.alt || '',
        sortOrder: image.sortOrder ?? index,
        visible: image.visible !== false
      }))
    });
    setEditorOpen(true);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
  };

  const addMediaToGallery = (url) => {
    if (mediaPickerTarget === 'cover') {
      setForm(prev => ({ ...prev, coverImage: url }));
      setMediaPickerOpen(false);
    } else if (mediaPickerTarget.startsWith('replace:')) {
      const index = Number(mediaPickerTarget.split(':')[1]);
      setForm(prev => ({
        ...prev,
        images: prev.images.map((image, imageIndex) => (
          imageIndex === index
            ? { ...image, url, title: '', altText: '', caption: '', description: '' }
            : image
        ))
      }));
      setMediaPickerOpen(false);
    } else {
      setSelectedMediaIds((ids) => ids.includes(url) ? ids.filter((id) => id !== url) : [...ids, url]);
    }
  };

  const addSelectedMedia = () => {
    const selectedMedia = media.filter((item) => selectedMediaIds.includes(item.url));
    setForm((prev) => ({
      ...prev,
      images: [
        ...prev.images,
        ...selectedMedia.map((item, index) => ({
          url: item.url,
          title: item.title || '',
          altText: item.altText || '',
          caption: item.caption || '',
          description: item.description || '',
          sortOrder: prev.images.length + index,
          visible: true
        }))
      ]
    }));
    setSelectedMediaIds([]);
    setMediaPickerOpen(false);
  };

  const removeImage = (index) => {
    setForm(prev => ({
      ...prev,
      images: prev.images.filter((_, idx) => idx !== index)
    }));
  };

  const updateImageMeta = (index, field, value) => {
    setForm(prev => {
      const images = [...prev.images];
      images[index] = { ...images[index], [field]: value };
      return { ...prev, images };
    });
  };

  // Move items in array for sorting
  const moveImage = (index, targetIndex) => {
    setForm(prev => {
      const images = [...prev.images];
      if (targetIndex < 0 || targetIndex >= images.length) return prev;
      
      // Swap items
      const temp = images[index];
      images[index] = images[targetIndex];
      images[targetIndex] = temp;
      
      // Reassign sortOrder
      return {
        ...prev,
        images: images.map((img, idx) => ({ ...img, sortOrder: idx }))
      };
    });
  };

  const saveGallery = async (e) => {
    e.preventDefault();
    const isNew = !form.id;
    const url = isNew ? '/admin/galleries' : `/admin/galleries/${form.id}`;
    const method = isNew ? 'POST' : 'PUT';
    
    try {
      const res = await api(url, {
        method,
        body: JSON.stringify(form)
      });
      if (res.ok) {
        setEditorOpen(false);
        fetchData();
      } else {
        const err = await res.json().catch(() => null);
        alert(err?.message || 'Could not save gallery.');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const deleteGallery = async (id) => {
    if (!await confirmAction({ title: 'Delete gallery?', description: 'The gallery will be permanently removed. Media library files will remain available.', confirmLabel: 'Delete gallery', tone: 'danger' })) return;
    try {
      const res = await api(`/admin/galleries/${id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchData();
      } else {
        alert('Could not delete gallery.');
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <Shell>
      <PageHeader
        eyebrow="Assets"
        title="Galleries"
        description="Curate media into polished, reusable visual collections."
        icon={GalleryHorizontalEnd}
        actions={<>
          <button type="button" className="btn btn-secondary" onClick={openInstagramFeedEditor} disabled={loading}>
            <Instagram size={15} /> Manage Instagram feed
          </button>
          <button type="button" className="btn" onClick={openNewEditor}><Plus size={15} /> New gallery</button>
        </>}
      />

      {loading ? (
        <div className="panel"><LoadingSkeleton rows={5} /></div>
      ) : galleries.length === 0 ? (
        <div className="panel"><p>No galleries found. Click Add New Gallery to get started.</p></div>
      ) : (
        <div className="panel" style={{ overflowX: 'auto', padding: 0 }}>
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: '80px' }}>Cover</th>
                <th>Title</th>
                <th>Slug</th>
                <th>Total Images</th>
                <th>Homepage</th>
                <th>Order</th>
                <th>Status</th>
                <th>Last Updated</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {galleries.map((g) => (
                <tr key={g.id}>
                  <td>
                    {g.coverImage ? (
                      <img src={g.coverImage} alt="" style={{ width: '60px', height: '40px', objectFit: 'cover', borderRadius: '4px' }} />
                    ) : (
                      <div style={{ width: '60px', height: '40px', background: 'rgba(255,255,255,0.05)', borderRadius: '4px' }} />
                    )}
                  </td>
                  <td>
                    <b style={{ color: '#fff' }}>{g.title}</b>
                    <br />
                    <small style={{ color: '#90a4ae' }}>{g.description?.substring(0, 50) || 'No description'}</small>
                  </td>
                  <td>{g.slug}</td>
                  <td>{g.images?.length || 0} images</td>
                  <td>{g.homeGallery ? 'Homepage gallery' : '—'}</td>
                  <td>{g.sortOrder ?? 0}</td>
                  <td>
                    <span className={`badge ${g.status === 'PUBLISHED' ? 'badge-published' : 'badge-draft'}`}>
                      {g.status}
                    </span>
                  </td>
                  <td>{new Date(g.updatedAt).toLocaleDateString()}</td>
                  <td>
                    <div className="table-actions">
                      <button type="button" className="btn btn-secondary" onClick={() => openEditEditor(g)} title="Edit gallery"><Edit size={14} /></button>
                      <button type="button" className="btn btn-danger" onClick={() => deleteGallery(g.id)} title="Delete gallery"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Editor Modal Sheet */}
      {editorOpen && (
        <div className="modal-overlay" onClick={() => setEditorOpen(false)}>
          <form className="modal-content" onClick={(e) => e.stopPropagation()} onSubmit={saveGallery} style={{ maxWidth: '900px', display: 'flex', flexDirection: 'column', height: '90vh' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '12px', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, color: '#fff' }}>{form.slug === INSTAGRAM_FEED_SLUG ? 'Manage Instagram Feed' : form.id ? 'Edit Gallery' : 'Create Gallery'}</h3>
              <button type="button" onClick={() => setEditorOpen(false)} style={{ background: 'transparent', border: 'none', color: '#fff', fontSize: '1.2rem', cursor: 'pointer' }}>✕</button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '20px', paddingRight: '6px' }}>
              {/* Main settings column */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <label>Gallery Title</label>
                <input className="input" name="title" value={form.title} onChange={handleInputChange} required />

                <label>Slug (optional)</label>
                <input className="input" name="slug" value={form.slug} onChange={handleInputChange} placeholder="auto-generated-from-title" readOnly={form.slug === INSTAGRAM_FEED_SLUG} />

                <label>Description</label>
                <textarea className="input" name="description" rows="2" value={form.description} onChange={handleInputChange} />
                <label>Display Order</label>
                <input className="input" type="number" name="sortOrder" value={form.sortOrder} onChange={handleInputChange} />
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="checkbox"
                    checked={form.homeGallery}
                    disabled={form.slug === INSTAGRAM_FEED_SLUG}
                    onChange={(e) => setForm((prev) => ({ ...prev, homeGallery: e.target.checked }))}
                  />
                  Use as the homepage food gallery
                </label>

                {/* Gallery Images List with Sorting */}
                <div style={{ marginTop: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <label style={{ margin: 0 }}>{form.slug === INSTAGRAM_FEED_SLUG ? `Instagram Posts (${form.images.length})` : `Gallery Images (${form.images.length})`}</label>
                    <button type="button" className="btn" style={{ padding: '6px 12px', fontSize: '0.8rem' }} onClick={() => { setMediaPickerTarget('images'); setSelectedMediaIds([]); setMediaPickerOpen(true); }}>
                        + Add {form.slug === INSTAGRAM_FEED_SLUG ? 'Post Image' : 'Image'}
                    </button>
                  </div>

                    {form.slug === INSTAGRAM_FEED_SLUG ? (
                      <p style={{ margin: '0 0 10px', color: '#aeb8bf', fontSize: '0.82rem', lineHeight: 1.5 }}>
                        Upload new photos in Media Library, add them here, then enter each original Instagram post URL and caption. Use the arrows to set display order.
                      </p>
                    ) : null}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {form.images.length > 0 ? (
                      form.images.map((img, idx) => (
                        <div
                          key={`${img.url}-${idx}`}
                          draggable
                          onDragStart={() => { draggedImageIndex.current = idx; }}
                          onDragOver={(event) => event.preventDefault()}
                          onDrop={(event) => {
                            event.preventDefault();
                            if (draggedImageIndex.current !== null) moveImage(draggedImageIndex.current, idx);
                            draggedImageIndex.current = null;
                          }}
                          onDragEnd={() => { draggedImageIndex.current = null; }}
                          style={{ display: 'grid', gridTemplateColumns: '80px 1fr auto', gap: '12px', background: img.visible === false ? 'rgba(255,255,255,0.01)' : 'rgba(255,255,255,0.02)', opacity: img.visible === false ? 0.65 : 1, padding: '10px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.06)', cursor: 'grab' }}
                        >
                          <img src={img.url} alt="" style={{ width: '80px', height: '60px', objectFit: 'cover', borderRadius: '4px' }} />
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <input
                              className="input"
                              aria-label="Image title"
                              placeholder="Image title"
                              value={img.title || ''}
                              onChange={(e) => updateImageMeta(idx, 'title', e.target.value)}
                              style={{ margin: 0, padding: '4px 8px', fontSize: '0.8rem' }}
                            />
                            <input 
                              className="input" 
                              aria-label="Image alt text"
                              placeholder="Alt text" 
                              value={img.altText || ''} 
                              onChange={(e) => updateImageMeta(idx, 'altText', e.target.value)} 
                              style={{ margin: 0, padding: '4px 8px', fontSize: '0.8rem' }}
                            />
                            <input 
                              className="input" 
                              aria-label="Image caption"
                              placeholder="Caption" 
                              value={img.caption || ''} 
                              maxLength={form.slug === INSTAGRAM_FEED_SLUG ? 2400 : 300}
                              onChange={(e) => updateImageMeta(idx, 'caption', e.target.value)} 
                              style={{ margin: 0, padding: '4px 8px', fontSize: '0.8rem' }}
                            />
                            {form.slug === INSTAGRAM_FEED_SLUG ? (
                              <input
                                className="input"
                                type="url"
                                aria-label="Original Instagram post URL"
                                placeholder="https://www.instagram.com/p/..."
                                value={img.permalink || ''}
                                onChange={(e) => updateImageMeta(idx, 'permalink', e.target.value)}
                                required={img.visible !== false}
                                style={{ margin: 0, padding: '4px 8px', fontSize: '0.8rem' }}
                              />
                            ) : null}
                            <input
                              className="input"
                              aria-label="Image description"
                              placeholder="Description (optional)"
                              value={img.description || ''}
                              onChange={(e) => updateImageMeta(idx, 'description', e.target.value)}
                              style={{ margin: 0, padding: '4px 8px', fontSize: '0.8rem' }}
                            />
                            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem' }}>
                              <input
                                type="checkbox"
                                checked={img.visible !== false}
                                onChange={(e) => updateImageMeta(idx, 'visible', e.target.checked)}
                              />
                              Published
                            </label>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '4px' }}>
                            <button type="button" className="btn btn-action-arrow" disabled={idx === 0} onClick={() => moveImage(idx, idx - 1)} aria-label="Move image up">▲</button>
                            <button type="button" className="btn btn-action-arrow" disabled={idx === form.images.length - 1} onClick={() => moveImage(idx, idx + 1)} aria-label="Move image down">▼</button>
                            <button type="button" className="btn btn-secondary" onClick={() => { setMediaPickerTarget(`replace:${idx}`); setSelectedMediaIds([]); setMediaPickerOpen(true); }}>Replace</button>
                            <button type="button" className="btn btn-action-delete" onClick={() => removeImage(idx)}>✕</button>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div style={{ border: '2px dashed rgba(255,255,255,0.05)', padding: '30px', textAlign: 'center', color: '#666', borderRadius: '6px' }}>
                        No images added yet. Click + Add Image to insert.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Sidebar Config column */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '16px' }}>
                  <label>Status</label>
                  <select className="input" name="status" value={form.status} onChange={handleInputChange} disabled={form.slug === INSTAGRAM_FEED_SLUG}>
                    <option value="DRAFT">Draft</option>
                    <option value="PUBLISHED">Published</option>
                  </select>
                  <button className="btn" type="submit" style={{ width: '100%' }}>Save Gallery</button>
                </div>

                <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '16px' }}>
                  <label>Cover Image</label>
                  {form.coverImage ? (
                    <div style={{ position: 'relative', aspectRatio: '1.5', background: '#000', borderRadius: '4px', overflow: 'hidden' }}>
                      <img src={form.coverImage} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      <button 
                        type="button" 
                        onClick={() => setForm(prev => ({ ...prev, coverImage: '' }))}
                        style={{ position: 'absolute', top: '5px', right: '5px', background: 'rgba(0,0,0,0.7)', border: 'none', color: '#fff', borderRadius: '50%', width: '20px', height: '20px', cursor: 'pointer', fontSize: '0.7rem' }}
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <div style={{ border: '2px dashed rgba(255,255,255,0.05)', padding: '15px', textAlign: 'center', color: '#666', fontSize: '0.8rem', borderRadius: '4px' }}>
                      No cover selected
                    </div>
                  )}
                  <button type="button" className="btn" style={{ background: 'rgba(255,255,255,0.06)', color: '#fff' }} onClick={() => { setMediaPickerTarget('cover'); setMediaPickerOpen(true); }}>
                    Choose Cover
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Media Picker Modal Overlay */}
      {mediaPickerOpen && (
        <div className="modal-overlay" onClick={() => setMediaPickerOpen(false)} style={{ zIndex: 1100 }}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '700px', display: 'flex', flexDirection: 'column', height: '70vh' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '12px', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, color: '#fff' }}>Choose Image</h3>
              <button onClick={() => setMediaPickerOpen(false)} style={{ background: 'transparent', border: 'none', color: '#fff', fontSize: '1.2rem', cursor: 'pointer' }}>✕</button>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', alignContent: 'start', gap: '10px' }}>
              {media.length > 0 ? (
                media.map(item => (
                  <button
                    type="button"
                    key={item.id}
                    className="media-card"
                    onClick={() => addMediaToGallery(item.url)}
                    aria-label={`${mediaPickerTarget === 'images' ? (selectedMediaIds.includes(item.url) ? 'Deselect' : 'Select') : 'Use'} ${item.title || item.filename}`}
                    style={{
                      padding: 0,
                      overflow: 'hidden',
                      border: selectedMediaIds.includes(item.url) ? '2px solid #c5a059' : undefined,
                      cursor: 'pointer'
                    }}
                  >
                    <img src={item.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </button>
                ))
              ) : (
                <p style={{ color: '#666', gridColumn: '1/-1', textAlign: 'center' }}>No media uploads found.</p>
              )}
            </div>
            {mediaPickerTarget === 'images' && (
              <button type="button" className="btn" onClick={addSelectedMedia} disabled={!selectedMediaIds.length} style={{ marginTop: '14px' }}>
                Add {selectedMediaIds.length ? `${selectedMediaIds.length} selected image${selectedMediaIds.length === 1 ? '' : 's'}` : 'selected images'}
              </button>
            )}
          </div>
        </div>
      )}
    </Shell>
  );
}
