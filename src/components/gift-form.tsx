'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition, type ChangeEvent, type FormEvent } from 'react';
import { addGiftAction, deleteGiftAction, updateGiftAction } from '@/app/actions';
import type { Gift } from '@/db/schema';
import { safeImageURL } from '@/lib/gift-input';
import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_BYTES } from '@/lib/image-upload';
import { GiftImage } from './gift-image';
export function GiftForm({ gift }: { gift?: Gift }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const mutationPending = useRef(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [imageURL, setImageURL] = useState(gift?.imageURL ?? '');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewSrc = safeImageURL(imageURL);

  function resetFileInput() {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size === 0) {
      setUploadError('Image file is empty.');
      resetFileInput();
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setUploadError('Image must be 4 MB or smaller.');
      resetFileInput();
      return;
    }
    if (file.type && !(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
      setUploadError('Unsupported image format. Use JPEG, PNG, WebP, or GIF.');
      resetFileInput();
      return;
    }

    setIsUploading(true);
    setUploadError(null);
    setError(null);
    try {
      const body = new FormData();
      body.set('file', file);
      const response = await fetch('/api/images', {
        method: 'POST',
        body,
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; url?: string; error?: string }
        | null;
      if (!response.ok || !data?.ok || !data.url) {
        setUploadError(data?.error ?? 'Could not upload image. Try again.');
        return;
      }
      setImageURL(data.url);
      resetFileInput();
    } catch {
      setUploadError('Could not upload image. Try again.');
    } finally {
      setIsUploading(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending || isUploading || mutationPending.current) return;
    setError(null);

    const form = event.currentTarget;
    const priceInput = form.elements.namedItem(
      'estimatedPrice',
    ) as HTMLInputElement | null;
    if (priceInput?.validity.badInput) {
      setError('Estimated price must be a number.');
      return;
    }

    const formData = new FormData(form);
    const payload = {
      name: String(formData.get('name') ?? ''),
      description: String(formData.get('description') ?? ''),
      imageURL: String(formData.get('imageURL') ?? ''),
      purchaseURL: String(formData.get('purchaseURL') ?? ''),
      estimatedPrice: String(formData.get('estimatedPrice') ?? ''),
      tags: String(formData.get('tags') ?? ''),
      isClaimable: formData.has('isClaimable'),
    };
    mutationPending.current = true;

    startTransition(async () => {
      try {
        const result = gift
          ? await updateGiftAction({ giftId: gift.id, ...payload })
          : await addGiftAction(payload);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        router.push('/');
        router.refresh();
      } catch {
        setError(`Could not ${gift ? 'save' : 'add'} gift. Try again.`);
      } finally {
        mutationPending.current = false;
      }
    });
  }

  function handleDelete() {
    if (!gift || isPending || isUploading || mutationPending.current) return;
    mutationPending.current = true;
    setDeleteError(null);
    startTransition(async () => {
      try {
        const result = await deleteGiftAction({ giftId: gift.id });
        if (!result.ok) {
          setDeleteError(result.error);
          mutationPending.current = false;
          return;
        }
        window.location.replace('/');
      } catch {
        setDeleteError('Could not delete gift. Try again.');
        mutationPending.current = false;
      }
    });
  }

  return (
    <div className="form-panel surface">
      <form className="gift-form" onSubmit={handleSubmit} noValidate>
        {error ? (
          <p role="alert" className="inline-alert">
            {error}
          </p>
        ) : null}

        <div className="form-group">
          <label htmlFor="name" className="form-label">
            Gift Name
          </label>
          <input
            type="text"
            id="name"
            name="name"
            defaultValue={gift?.name ?? ''}
            className="form-input"
            required
            disabled={isPending}
          />
        </div>

        <div className="form-group">
          <label htmlFor="description" className="form-label">
            Gift Description
          </label>
          <textarea
            id="description"
            name="description"
            defaultValue={gift?.description ?? ''}
            className="form-textarea"
            rows={5}
            disabled={isPending}
          />
        </div>

        <div className="form-group">
          <label htmlFor="tags" className="form-label">
            Tags / categories (optional)
          </label>
          <input
            type="text"
            id="tags"
            name="tags"
            defaultValue={gift?.tags.join(', ') ?? ''}
            placeholder="e.g. books, photography"
            className="form-input"
            aria-describedby="tags-help"
            disabled={isPending}
          />
          <p id="tags-help" className="form-help">
            Separate tags with commas. Up to 8 tags, 40 characters each.
            Tags are saved in lowercase; leave blank to remove them.
          </p>
        </div>

        <div className="form-group">
          <label htmlFor="imageUpload" className="form-label">
            Upload Image (optional)
          </label>
          <input
            ref={fileInputRef}
            type="file"
            id="imageUpload"
            accept={ALLOWED_IMAGE_MIME_TYPES.join(',')}
            className="form-file-input"
            disabled={isPending || isUploading}
            onChange={handleFileChange}
            aria-describedby="image-upload-help"
          />
          <p id="image-upload-help" className="form-help">
            JPEG, PNG, WebP, or GIF up to 4 MB. Uploading fills in the Image URL
            below automatically.
          </p>
          {isUploading ? (
            <p className="form-help" aria-live="polite">
              Uploading image…
            </p>
          ) : null}
          {uploadError ? (
            <p role="alert" className="inline-alert">
              {uploadError}
            </p>
          ) : null}
        </div>

        <div className="form-group">
          <label htmlFor="imageURL" className="form-label">
            Image URL (optional)
          </label>
          <input
            type="text"
            inputMode="url"
            id="imageURL"
            name="imageURL"
            value={imageURL}
            onChange={(e) => {
              setImageURL(e.target.value);
              setUploadError(null);
            }}
            className="form-input"
            disabled={isPending || isUploading}
          />
          {previewSrc ? (
            <div className="form-image-preview">
              <div className="form-image-preview-frame">
                <GiftImage src={previewSrc} alt="Gift image preview" />
              </div>
              <button
                type="button"
                className="btn-secondary"
                disabled={isPending || isUploading}
                onClick={() => {
                  setImageURL('');
                  setUploadError(null);
                  resetFileInput();
                }}
              >
                Remove image
              </button>
            </div>
          ) : null}
        </div>

        <div className="form-group">
          <label htmlFor="purchaseURL" className="form-label">
            Purchase URL (optional)
          </label>
          <input
            type="url"
            id="purchaseURL"
            name="purchaseURL"
            defaultValue={gift?.purchaseURL ?? ''}
            className="form-input"
            disabled={isPending}
          />
        </div>

        <div className="form-group">
          <label htmlFor="estimatedPrice" className="form-label">
            Estimated Price (optional)
          </label>
          <input
            type="number"
            id="estimatedPrice"
            name="estimatedPrice"
            defaultValue={gift?.estimatedPrice ?? ''}
            step="any"
            className="form-input"
            disabled={isPending}
          />
        </div>

        <div className="form-group">
          <label htmlFor="isClaimable" className="claim-label">
            <input
              type="checkbox"
              id="isClaimable"
              name="isClaimable"
              defaultChecked={gift?.isClaimable ?? false}
              className="claim-checkbox"
              aria-describedby="claimable-help"
              disabled={isPending}
            />
            <span>Claimable</span>
          </label>
          <p id="claimable-help" className="form-help">
            Only one is wanted. Let someone claim this gift to avoid duplicates.
          </p>
        </div>

        <div className="form-actions">
          <button type="submit" className="btn-primary" disabled={isPending || isUploading}>
            {isPending ? (gift ? 'Saving…' : 'Adding…') : (gift ? 'Save Gift' : 'Add Gift')}
          </button>
          {gift ? (
            <button
              type="button"
              className="btn-secondary"
              disabled={isPending || isUploading}
              onClick={() => {
                if (isPending || isUploading || mutationPending.current) return;
                setDeleteError(null);
                dialogRef.current?.showModal();
              }}
            >
              Delete Gift
            </button>
          ) : null}
          <Link href="/" className="btn-secondary">
            Back to wishlist
          </Link>
        </div>
      </form>
      {gift ? (
        <dialog
          ref={dialogRef}
          className="claim-dialog"
          aria-labelledby="delete-gift-title"
          aria-describedby="delete-gift-description"
          onCancel={(event) => {
            if (isPending || mutationPending.current) event.preventDefault();
          }}
        >
          <h2 id="delete-gift-title" className="status-panel-title">
            Delete gift?
          </h2>
          <p id="delete-gift-description" className="status-panel-text">
            Delete “{gift.name}”? This is permanent and cannot be undone.
          </p>
          {deleteError ? (
            <p role="alert" className="inline-alert">{deleteError}</p>
          ) : null}
          <div className="form-actions">
            <button
              type="button"
              className="btn-secondary"
              autoFocus
              disabled={isPending}
              onClick={() => dialogRef.current?.close()}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={isPending}
              onClick={handleDelete}
            >
              {isPending ? 'Deleting…' : 'Confirm delete'}
            </button>
          </div>
        </dialog>
      ) : null}
    </div>
  );
}
