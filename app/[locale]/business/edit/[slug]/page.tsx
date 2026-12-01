'use client';
import { uploadWithProgress } from '@/lib/upload/uploadWithProgress';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { useForm, useFieldArray, FormProvider } from 'react-hook-form';
import { TradePickerField } from '@/components/pros/TradePickerField';
import type { FieldPath } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronDown, ChevronUp, Building2, Trash2, Globe, X, MessageCircle, Star, Home, Hammer, GripVertical, Phone, MapPin, AtSign, PenTool, Settings, FileText, ImagePlus, QrCode, ArrowUpCircle } from 'lucide-react';
import { SiNextdoor, SiWhatsapp, SiYelp, SiInstagram, SiFacebook, SiLinkedin, SiTelegram, SiGoogle } from 'react-icons/si';
import { AngiIcon } from '@/components/ui/icons/AngiIcon';

import { businessSchema, type BusinessFormValues } from '@/lib/schemas/business';
import { MAX_BUSINESS_GALLERY_IMAGES } from '@/lib/constants/businessGallery';
import { transformBusinessToProCardData } from '@/lib/utils/businessTransform';
import { normalizeLinks } from '@/lib/utils/normalizeLinks';
import { useAuth } from '@/contexts/AuthContext';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import AddressAutocomplete, { AddressData } from '@/components/AddressAutocomplete';
import { formatPhoneNumber } from '@/lib/utils/phoneFormat';
import { processLinkValue } from '@/lib/utils/link-processor';
import { LinkItem } from '@/components/proscard/ProLinks';
import { validateFileSize } from '@/lib/utils/image';
import { AddressRequiredModal } from '@/app/[locale]/(auth)/signup/components/AddressRequiredModal';
import { Breadcrumb } from '@/components/ui/Breadcrumb';
import { BackgroundImageEdit } from '@/components/businessdetails/BackgroundImageEdit';
import { parseObjectPosition, formatObjectPosition } from '@/lib/utils/backgroundPosition';
import { createSignInUrl } from '@/lib/redirect';
import type { Locale } from '@/i18n';
import { cardLinks } from '@/lib/utils/cardLinks';
import { primaryProAccountRole, proAccountRoleLabel, type ProAccountRole } from '@/lib/utils/proAccountRole';
import { UpgradeBusinessModal, type UpgradeResult } from '@/components/business/UpgradeBusinessModal';
import { FileDropTarget } from '@/components/ui/FileDropTarget';

interface SocialMediaOption {
  key: LinkItem['type'];
  label: string;
  useAtSymbol?: boolean;
  usePhoneIcon?: boolean;
  useGlobeIcon?: boolean;
  useMapIcon?: boolean;
  useStarIcon?: boolean;
  useHomeIcon?: boolean;
  useHammerIcon?: boolean;
  useWhatsAppIcon?: boolean;
  placeholder?: string;
}

const SOCIAL_MEDIA_OPTIONS: SocialMediaOption[] = [
  { key: 'phone', label: 'Phone', usePhoneIcon: true, placeholder: 'Phone number' },
  { key: 'qrcode', label: 'HPH QRcode', placeholder: 'HPH QRcode' },
  { key: 'location', label: 'Business Address', useMapIcon: true, placeholder: 'Business address' },
  { key: 'website', label: 'Website', useGlobeIcon: true, placeholder: 'website URL' },
  { key: 'instagram', label: 'Instagram', useAtSymbol: true, placeholder: 'Enter User Name' },
  { key: 'facebook', label: 'Facebook', useAtSymbol: true, placeholder: 'Enter User Name' },
  { key: 'whatsapp', label: 'WhatsApp', useWhatsAppIcon: true, placeholder: 'WhatsApp number' },
  { key: 'yelp', label: 'Yelp', useStarIcon: true, placeholder: 'Enter User Name' },
  { key: 'google', label: 'Google Reviews', placeholder: 'https://g.page/r/…/review' },
  { key: 'nextdoor', label: 'Nextdoor', useHomeIcon: true, placeholder: 'Enter User Name' },
  { key: 'angi', label: 'Angi', useHammerIcon: true, placeholder: 'Enter User Name' },
  { key: 'youtube', label: 'YouTube', useAtSymbol: true, placeholder: 'Enter User Name' },
  { key: 'tiktok', label: 'TikTok', useAtSymbol: true, placeholder: 'Enter User Name' },
  { key: 'linkedin', label: 'LinkedIn', useAtSymbol: true, placeholder: 'Enter User Name' },
  { key: 'telegram', label: 'Telegram', useAtSymbol: true, placeholder: 'Enter User Name' },
  { key: 'email', label: 'Email', placeholder: 'Email address' },
  { key: 'calendar', label: 'Schedule/Calendar', placeholder: 'Calendar URL' },
];

const linkLabels: Record<LinkItem['type'], string> = {
  website: 'Website',
  instagram: 'Instagram',
  facebook: 'Facebook',
  phone: 'Phone',
  qrcode: 'HPH QRcode',
  email: 'Email',
  calendar: 'Schedule/Calendar',
  location: 'Location',
  x: 'X (Twitter)',
  whatsapp: 'WhatsApp',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  linkedin: 'LinkedIn',
  telegram: 'Telegram',
  discord: 'Discord',
  yelp: 'Yelp',
  google: 'Google Reviews',
  nextdoor: 'Nextdoor',
  angi: 'Angi',
};

export default function EditBusinessPage() {
  const router = useRouter();
  const params = useParams();
  const locale = useLocale() as Locale;
  const tSearch = useTranslations('common.search');
  const tBusinessForm = useTranslations('businessForm');
  const tBrand = useTranslations('businessForm.brand');
  const tOwner = useTranslations('businessForm.owner');
  const slug = params.slug as string;
  const { user, isAuthenticated, isLoading: isAuthLoading, refreshRoles } = useAuth();
  /** Owner's public role. Handymen and installers get the Upgrade business button. */
  const [ownerRole, setOwnerRole] = useState<ProAccountRole | null>(null);
  const [savedLicenses, setSavedLicenses] = useState<Array<{ license: string; licenseNumber: string }>>([]);
  const [isUpgradeOpen, setIsUpgradeOpen] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);
  const galleryImageInputRef = useRef<HTMLInputElement>(null);
  const bgContainerRef = useRef<HTMLDivElement>(null);
  const [bgDragStart, setBgDragStart] = useState<{ clientX: number; clientY: number; posX: number; posY: number } | null>(null);

  const [isBusinessInfoOpen, setIsBusinessInfoOpen] = useState(true);
  const [isAddressInfoOpen, setIsAddressInfoOpen] = useState(false);
  const [isServicesOpen, setIsServicesOpen] = useState(false);
  const [isImagesOpen, setIsImagesOpen] = useState(false);
  const [isContactInfoOpen, setIsContactInfoOpen] = useState(false);
  const [isLinksOpen, setIsLinksOpen] = useState(false);
  const [isOwnerOpen, setIsOwnerOpen] = useState(false);
  const [previewLogo, setPreviewLogo] = useState<string | null>(null);
  const [previewBg, setPreviewBg] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [selectedLinkType, setSelectedLinkType] = useState<LinkItem['type'] | ''>('');
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [galleryUploadError, setGalleryUploadError] = useState('');
  const [galleryUploading, setGalleryUploading] = useState(false);
  const [showAdjustHint, setShowAdjustHint] = useState(false);
  const [savedBgPosition, setSavedBgPosition] = useState('50% 50%');
  const [isAdjustMode, setIsAdjustMode] = useState(false);

  // We still need the internal business ID for updates
  const [businessId, setBusinessId] = useState<string | null>(null);
  // Track logo URL attempts for fallback
  const [logoUrlAttempts, setLogoUrlAttempts] = useState<Set<string>>(new Set());
  const [licenseCategories, setLicenseCategories] = useState<Array<{ id: string; code: string; name: string; requires_contractor_license: boolean; sort_order: number }>>([]);

  useEffect(() => {
    fetch('/api/license-categories')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.categories?.length) setLicenseCategories(data.categories);
      })
      .catch(() => {});
  }, []);

  const nonContractorCategories = useMemo(
    () => licenseCategories.filter((c) => !c.requires_contractor_license).sort((a, b) => a.sort_order - b.sort_order),
    [licenseCategories]
  );
  const isNonContractorLicense = (code: string) =>
    nonContractorCategories.some((c) => c.code === code);

  const methods = useForm<BusinessFormValues>({
    resolver: zodResolver(businessSchema),
    defaultValues: {
      businessName: '',
      slug: '',
      businessLogo: '',
      businessBackground: '',
      businessBackgroundPosition: '50% 50%',
      licenses: [{ license: '', licenseNumber: '' }],
      services: [],
      images: [],
      streetAddress: '',
      city: '',
      state: 'NV',
      zipCode: '',
      apartment: '',
      address: '',
      email: '',
      phone: '',
      mobilePhone: '',
      links: [],
      ownerBio: '',
      ownerExperience: '',
      ownerDegrees: '',
      ownerCertifications: '',
      ownerYearsExperience: '',
    },
  });

  const { register, control, handleSubmit, setValue, watch, reset, formState: { errors, isSubmitting } } = methods;

  const licenseErrors = errors.licenses as unknown as
    | Array<{
        license?: { message?: string; type?: string };
        licenseNumber?: { message?: string; type?: string };
      }>
    | undefined;

  const linkErrors = errors.links as unknown as
    | Array<{ url?: { message?: string }; value?: { message?: string } }>
    | undefined;

  const { fields: licenseFields, prepend: prependLicense, remove: removeLicense } = useFieldArray({
    control,
    name: 'licenses',
  });

  const { fields: serviceFields, prepend: prependService, remove: removeService, move: moveService } = useFieldArray({
    control,
    name: 'services',
  });

  const { append: appendLink, remove: removeLink, move: moveLink } = useFieldArray({
    control,
    name: 'links',
  });

  const watchedLinks = watch('links');
  const links = useMemo(() => watchedLinks ?? [], [watchedLinks]);
  const businessBackgroundPosition = watch('businessBackgroundPosition') ?? '50% 50%';
  const mobilePhone = watch('mobilePhone');
  const phone = watch('phone');
  const streetAddress = watch('streetAddress');
  const city = watch('city');
  const state = watch('state');
  const zipCode = watch('zipCode');
  const apartment = watch('apartment');
  const emailField = watch('email');
  const MAX_VISIBLE_LINKS = 7;
  const phoneNumber = mobilePhone || phone;

  // Track if data has been loaded to prevent auto-add during initial load
  const [dataLoaded, setDataLoaded] = useState(false);

  // Drag-to-position background image
  useEffect(() => {
    if (!bgDragStart || !bgContainerRef.current) return;
    const onMove = (e: MouseEvent) => {
      const rect = bgContainerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const deltaX = ((e.clientX - bgDragStart.clientX) / rect.width) * 100;
      const deltaY = ((e.clientY - bgDragStart.clientY) / rect.height) * 100;
      const newX = Math.min(100, Math.max(0, bgDragStart.posX - deltaX));
      const newY = Math.min(100, Math.max(0, bgDragStart.posY - deltaY));
      setValue('businessBackgroundPosition', formatObjectPosition(newX, newY));
    };
    const onUp = () => setBgDragStart(null);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [bgDragStart, setValue]);

  // Auto-add phone number if available and not already added (only after data is loaded)
  useEffect(() => {
    if (dataLoaded && phoneNumber && !links.some(link => link.type === 'phone')) {
      const processed = processLinkValue('phone', phoneNumber);
      const currentLinks = links;
      const existingIndex = currentLinks.findIndex(link => link.type === 'phone');
      
      if (existingIndex >= 0) {
        setValue(`links.${existingIndex}.url`, processed.processedUrl);
        setValue(`links.${existingIndex}.value`, processed.displayValue);
      } else {
        appendLink({ type: 'phone', url: processed.processedUrl, value: processed.displayValue });
      }
    }
  }, [dataLoaded, phoneNumber, links, setValue, appendLink]); // Only run when phoneNumber changes or links array changes

  const updateLink = (type: LinkItem['type'], url?: string, value?: string) => {
    const currentLinks = watch('links') || [];
    const newLinks = [...currentLinks];
    const existingIndex = newLinks.findIndex(link => link.type === type);
    
    // If no values provided and it exists, it's a removal request
    if (existingIndex >= 0 && url === undefined && value === undefined) {
      newLinks.splice(existingIndex, 1);
      setValue('links', newLinks, { shouldValidate: true });
      return;
    }

    const linkData = { 
      type, 
      url: url || '', 
      value: value || '' 
    };

    if (existingIndex >= 0) {
      setValue(`links.${existingIndex}.type`, type);
      setValue(`links.${existingIndex}.url`, linkData.url);
      setValue(`links.${existingIndex}.value`, linkData.value);
    } else {
      // Limit to 15 links
      if (newLinks.length < 15) {
        appendLink(linkData);
      }
    }
  };

  const reorderLinks = (fromIndex: number, toIndex: number) => {
    moveLink(fromIndex, toIndex);
  };

  const getDisplayValue = (link: LinkItem): string => {
    if (link.type === 'location' && link.url) {
      try {
        const urlObj = new URL(link.url);
        const query = urlObj.searchParams.get('query');
        return query ? decodeURIComponent(query) : link.url;
      } catch {
        return link.url;
      }
    }
    return link.value || link.url || '';
  };

  const formatInputValue = (type: LinkItem['type'], value: string): string => {
    if (!value) return '';
    
    const option = SOCIAL_MEDIA_OPTIONS.find(opt => opt.key === type);
    if (!option) return value;
    
    if (option.useAtSymbol) return value.replace(/^@/, '');
    if (option.useGlobeIcon) return value.replace(/^https?:\/\//, '').replace(/^www\./, '');
    
    if (type === 'yelp') return value.replace(/^(https?:\/\/)?(www\.)?yelp\.com\/biz\//, '');
    if (type === 'nextdoor') return value.replace(/^(https?:\/\/)?(www\.)?nextdoor\.com\/pages\//, '');
    
    return value;
  };

  const handleInputChange = (index: number, value: string) => {
    const link = links[index];
    if (!link) return;
    const processed = processLinkValue(link.type, value);
    setValue(`links.${index}.url`, processed.processedUrl);
    setValue(`links.${index}.value`, processed.displayValue);
  };

  const handleLinkSelection = (linkKey: string) => {
    if (!linkKey) return;
    const linkType = linkKey as LinkItem['type'];
    if (showAddressModal) setShowAddressModal(false);

    const selectedOption = SOCIAL_MEDIA_OPTIONS.find(option => option.key === linkType);
    let rawValue = '';

    if ((linkType === 'phone' || linkType === 'whatsapp') && phoneNumber) {
      rawValue = phoneNumber;
    } else if (linkType === 'email' && emailField) {
      rawValue = emailField;
    } else if (selectedOption?.useAtSymbol) {
      rawValue = '@';
    } else if (selectedOption?.useGlobeIcon) {
      rawValue = 'https://';
    } else if (selectedOption?.useMapIcon) {
      const isAddressComplete = streetAddress && city && state && zipCode;
      if (!isAddressComplete) {
        setShowAddressModal(true);
        setSelectedLinkType('');
        return;
      }
      const addressParts = [streetAddress, apartment, city, state, zipCode, 'USA'].filter(Boolean);
      rawValue = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressParts.join(', '))}`;
    }

    const processed = processLinkValue(linkType, rawValue);
    updateLink(linkType, processed.processedUrl, processed.displayValue);
    setSelectedLinkType('');
  };

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/html', '');
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    setDragOverIndex(index);
  };

  const handleDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    if (draggedIndex !== null && draggedIndex !== dropIndex) {
      reorderLinks(draggedIndex, dropIndex);
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleRemoveLink = (index: number) => {
    const linkToRemove = links[index];
    if (!linkToRemove) return;
    if (phoneNumber && linkToRemove.type === 'phone') {
      if (!links.some(link => link.type === 'whatsapp')) return;
    }
    removeLink(index);
  };

  const hasPhoneLink = links.some(link => link.type === 'phone');
  const availableOptions = SOCIAL_MEDIA_OPTIONS.filter(option => {
    if (links.length >= 15) return false;
    if (option.key === 'phone' && (!phoneNumber || hasPhoneLink)) return false;
    return !links.some(link => link.type === option.key);
  });

  // Redirect if not authenticated
  useEffect(() => {
    if (!isAuthLoading && !isAuthenticated) {
      router.push(createSignInUrl(locale, `/business/edit/${slug}`));
    }
  }, [isAuthenticated, isAuthLoading, router, slug, locale]);

  // Show "drag to position" hint for a few seconds when user clicks "Adjust image"
  useEffect(() => {
    if (!showAdjustHint) return;
    const t = setTimeout(() => setShowAdjustHint(false), 4000);
    return () => clearTimeout(t);
  }, [showAdjustHint]);

  // Load business data - fetch from API first to get latest data including images
  useEffect(() => {
    if (!slug) return;

    const loadBusinessData = async () => {
      try {
        // First, try to fetch from API (database) to get latest data including images
        let business: any = null;
        
        try {
          const response = await fetch(`/api/businesses/${slug}`, {
            method: 'GET',
            credentials: 'include',
          });
          
          if (response.ok) {
            const result = await response.json();
            business = result.business;
            setOwnerRole(primaryProAccountRole(Array.isArray(result.ownerRoles) ? result.ownerRoles : []));
          } else {
            // Log the error response for debugging
            const errorData = await response.json().catch(() => ({}));
            console.warn(`[Business Edit] API returned ${response.status}:`, errorData);
            console.warn(`[Business Edit] Attempted to fetch business with slug:`, slug);
          }
        } catch (apiError) {
          console.error('[Business Edit] Error fetching business from API:', apiError);
        }

        if (business) {
          setBusinessId(business.id);
          // Map stored data back to BusinessFormValues
          const mappedLicenses =
            business.licenses?.map((license: any) => ({
              license: license.license,
              licenseNumber: license.licenseNumber,
            })) ?? [{ license: '', licenseNumber: '' }];
          setSavedLicenses(
            mappedLicenses.filter((l: { license?: string }) => !!l.license && l.license !== 'GENERAL')
          );

          const mappedServices = (business.services && Array.isArray(business.services))
            ? business.services.map((s: string) => ({ name: typeof s === 'string' ? s : (s as { name?: string })?.name ?? '' }))
            : [];

          const mappedImages = (business.images && Array.isArray(business.images)) ? business.images : [];

          const formData: BusinessFormValues = {
            businessName: business.businessName || '',
            primaryTrade: business.proTrade || undefined,
            trades: Array.isArray(business.trades) ? business.trades : [],
            slug: business.slug || '',
            companyDescription: business.companyDescription || '',
            ownerBio: business.ownerBio || '',
            ownerExperience: business.ownerExperience || '',
            ownerDegrees: business.ownerDegrees || '',
            ownerCertifications: business.ownerCertifications || '',
            ownerYearsExperience: business.ownerYearsExperience != null ? String(business.ownerYearsExperience) : '',
            businessLogo: business.businessLogo || business.logo || '',
            businessBackground: business.businessBackground || '',
            businessBackgroundPosition: (business as { businessBackgroundPosition?: string }).businessBackgroundPosition ?? '50% 50%',
            licenses: mappedLicenses,
            services: mappedServices.length > 0 ? mappedServices : [],
            images: mappedImages,
            streetAddress: business.streetAddress || '',
            city: business.city || '',
            state: business.state || 'NV',
            zipCode: business.zipCode || '',
            apartment: business.apartment || '',
            address: business.address || business.streetAddress || '',
            email: business.email || '',
            phone: business.phone || '',
            mobilePhone: business.mobilePhone || '',
            links: cardLinks(normalizeLinks(business.links), business.slug || '', true),
          };
          
          reset(formData);
          // Set preview images - use URLs from database as-is
          // Don't normalize - the database already has the correct URLs
          // The fallback mechanism in the Image component will handle any edge cases
          const logoUrl = business.businessLogo || business.logo || null;
          const bgUrl = business.businessBackground || null;

          setPreviewLogo(logoUrl);
          setPreviewBg(bgUrl);
          setSavedBgPosition((business as { businessBackgroundPosition?: string }).businessBackgroundPosition ?? '50% 50%');
          setDataLoaded(true);
        } else {
          console.error('[Business Edit] Business not found');
          setErrorMessage('Business not found. Please check the URL or try refreshing the page.');
          setDataLoaded(true);
        }
      } catch (error) {
        console.error('Error loading business data:', error);
        setErrorMessage('Failed to load business data');
        setDataLoaded(true);
      }
    };

    loadBusinessData();
  }, [slug, reset]);

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMessage(tBrand('imageTypeError'));
      if (logoInputRef.current) {
        logoInputRef.current.value = '';
      }
      return;
    }

    if (!validateFileSize(file, 5)) {
      setErrorMessage(tBrand('imageSizeError'));
      if (logoInputRef.current) {
        logoInputRef.current.value = '';
      }
      return;
    }

    if (!businessId) {
      setErrorMessage('Business ID is required. Please wait for the page to finish loading.');
      console.error('[Business Edit] Cannot upload logo: businessId is null');
      if (logoInputRef.current) {
        logoInputRef.current.value = '';
      }
      return;
    }

    // Show preview immediately
    const reader = new FileReader();
    reader.onloadend = () => {
      setPreviewLogo(reader.result as string);
    };
    reader.readAsDataURL(file);

    // Resize and upload to storage
    try {
      const { resizeImage, base64ToFile } = await import('@/lib/utils/image');
      
      // Resize image first
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const resizedBase64 = await resizeImage(base64, 200, 200, 0.7);
      setPreviewLogo(resizedBase64);

      // Convert base64 to File for upload
      const resizedFile = base64ToFile(resizedBase64, file.name);

      // Upload to storage
      const formDataObj = new FormData();
      formDataObj.append('file', resizedFile);
      formDataObj.append('businessId', businessId);

      const response = await uploadWithProgress('/api/storage/upload-business-logo', {
        method: 'POST',
        body: formDataObj,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to upload image');
      }

      const result = await response.json();

      // Delete old logo if it exists and is from storage
      const oldLogo = watch('businessLogo');
      if (oldLogo && 
          oldLogo.startsWith('http') && 
          oldLogo.includes('business-logos')) {
        try {
          await fetch(`/api/storage/delete?bucket=business-logos&path=${encodeURIComponent(oldLogo)}`, {
            method: 'DELETE',
          });
        } catch (deleteError) {
          console.warn('Failed to delete old logo:', deleteError);
        }
      }

      // Store the URL instead of base64
      setValue('businessLogo', result.url);
      // Update preview to show the uploaded URL (not base64)
      setPreviewLogo(result.url);
      setErrorMessage(''); // Clear any previous errors
    } catch (error) {
      console.error('Error uploading logo:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Failed to upload logo');
      setPreviewLogo(null);
    }
  };

  const handleRemoveLogo = () => {
    setPreviewLogo(null);
    setValue('businessLogo', '');
    if (logoInputRef.current) {
      logoInputRef.current.value = '';
    }
  };

  const handleBgChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMessage(tBrand('imageTypeError'));
      if (bgInputRef.current) {
        bgInputRef.current.value = '';
      }
      return;
    }

    if (!validateFileSize(file, 5)) {
      setErrorMessage(tBrand('imageSizeError'));
      if (bgInputRef.current) {
        bgInputRef.current.value = '';
      }
      return;
    }

    if (!businessId) {
      setErrorMessage('Business ID is required');
      if (bgInputRef.current) {
        bgInputRef.current.value = '';
      }
      return;
    }

    // Show preview immediately
    const reader = new FileReader();
    reader.onloadend = () => {
      setPreviewBg(reader.result as string);
    };
    reader.readAsDataURL(file);

    // Resize and upload to storage
    try {
      const { resizeImage, base64ToFile } = await import('@/lib/utils/image');
      
      // Resize image first
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const resizedBase64 = await resizeImage(base64, 800, 400, 0.6);
      setPreviewBg(resizedBase64);

      // Convert base64 to File for upload
      const resizedFile = base64ToFile(resizedBase64, file.name);

      // Upload to storage
      const formDataObj = new FormData();
      formDataObj.append('file', resizedFile);
      formDataObj.append('businessId', businessId);

      const response = await uploadWithProgress('/api/storage/upload-business-background', {
        method: 'POST',
        credentials: 'include',
        body: formDataObj,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to upload image');
      }

      const result = await response.json();

      // Store the URL instead of base64; reset position so Edit (not Save) shows for new image
      setValue('businessBackground', result.url);
      setValue('businessBackgroundPosition', '50% 50%');
      setSavedBgPosition('50% 50%');
      setIsAdjustMode(false);
    } catch (error) {
      console.error('Error uploading background:', error);
      setErrorMessage(error instanceof Error ? error.message : 'Failed to upload background');
      setPreviewBg(null);
    }
  };

  const handleRemoveBg = () => {
    setPreviewBg(null);
    setValue('businessBackground', '');
    if (bgInputRef.current) {
      bgInputRef.current.value = '';
    }
  };

  const handleGalleryImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    e.target.value = '';
    if (!fileList?.length) return;

    if (!businessId) {
      setGalleryUploadError('Business ID is required. Please wait for the page to finish loading.');
      return;
    }

    let current = watch('images') ?? [];
    if (current.length >= MAX_BUSINESS_GALLERY_IMAGES) {
      setGalleryUploadError(`Maximum ${MAX_BUSINESS_GALLERY_IMAGES} images allowed.`);
      return;
    }

    const remaining = MAX_BUSINESS_GALLERY_IMAGES - current.length;
    const imageFiles = Array.from(fileList)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, remaining);

    const invalidSize = imageFiles.find((f) => !validateFileSize(f, 5));
    if (invalidSize) {
      setGalleryUploadError(tBrand('imageSizeError'));
      return;
    }
    if (imageFiles.length === 0) {
      setGalleryUploadError(tBrand('imageTypeError'));
      return;
    }

    setGalleryUploadError('');
    setGalleryUploading(true);
    try {
      for (const file of imageFiles) {
        const formDataObj = new FormData();
        formDataObj.append('file', file);
        formDataObj.append('businessId', businessId);

        const response = await uploadWithProgress('/api/storage/upload-business-image', {
          method: 'POST',
          credentials: 'include',
          body: formDataObj,
        });

        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          let msg = (result as { error?: string; details?: string }).error ?? (result as { details?: string }).details ?? 'Failed to upload image';
          if (response.status === 401) {
            msg = 'Session expired or not signed in. Please refresh the page and sign in again.';
          } else if (response.status === 403) {
            msg = (result as { error?: string }).error ?? 'You do not have permission to add images to this business.';
          }
          console.error('[Business Edit] Gallery upload failed', {
            status: response.status,
            statusText: response.statusText,
            error: (result as { error?: string }).error,
            details: (result as { details?: string }).details,
          });
          throw new Error(msg);
        }

        const url = (result as { url?: string }).url;
        if (url) {
          current = [...current, url];
          setValue('images', current, { shouldDirty: true, shouldValidate: true });
        } else {
          setGalleryUploadError('Upload succeeded but no image URL was returned. Please try again.');
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to upload image';
      setGalleryUploadError(message);
    } finally {
      setGalleryUploading(false);
    }
  };

  const handleAddressSelect = (addressData: AddressData) => {
    setValue('address', addressData.fullAddress);
    setValue('streetAddress', addressData.streetAddress);
    setValue('city', addressData.city);
    setValue('state', addressData.state);
    setValue('zipCode', addressData.zipCode);
    if (addressData.apartment) setValue('apartment', addressData.apartment);
  };

  const canUpgrade = !!businessId && (ownerRole === 'handyman' || ownerRole === 'installer');

  /** The server added the license. Merge it into the form so the next Save keeps it. */
  const handleUpgraded = async (result: UpgradeResult) => {
    const current = (watch('licenses') || []).filter((l) => l.license?.trim());
    const added = result.licenses.filter(
      (l) => l.license && !current.some((c) => c.license === l.license && (c.licenseNumber || '') === (l.licenseNumber || ''))
    );
    setValue('licenses', [...added, ...current]);
    setSavedLicenses(result.licenses);
    setValue('businessName', result.businessName);
    setOwnerRole(result.accountRole);
    await refreshRoles();
    setErrorMessage('');
    setSuccessMessage(`This business is now a ${proAccountRoleLabel(result.accountRole)}.`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const onSubmit = async (data: BusinessFormValues) => {
    try {
      if (!businessId) {
        setErrorMessage('Business ID missing');
        return;
      }

      setErrorMessage('');
      setSuccessMessage('');

      const userId = user?.id;
      if (!userId) {
        setErrorMessage('User ID missing');
        return;
      }

      const links = normalizeLinks(data.links);
      const yearsText = data.ownerYearsExperience?.trim() ?? '';
      const ownerYearsExperience = yearsText === '' ? undefined : Number(yearsText);

      const transformedData = transformBusinessToProCardData({
        ...data,
        id: businessId,
        userId,
        links,
        ownerYearsExperience,
      });

      let slugValue = data.slug || transformedData.slug || '';
      if (!slugValue || slugValue.startsWith('business_')) {
        slugValue = transformedData.slug || data.slug;
      }

      // Get CSRF token for authenticated request
      let csrfToken: string;
      try {
        const csrfResponse = await fetch('/api/csrf-token', {
          method: 'GET',
          credentials: 'include',
        });
        
        if (!csrfResponse.ok) {
          const errorText = await csrfResponse.text();
          console.error('[Business Edit] CSRF token request failed:', {
            status: csrfResponse.status,
            statusText: csrfResponse.statusText,
            error: errorText,
          });
          throw new Error('Failed to get CSRF token');
        }
        
        const csrfData = await csrfResponse.json();
        const token = csrfData?.csrfToken ?? csrfData?.token;
        if (typeof token !== 'string' || !token.trim()) {
          throw new Error('Invalid CSRF token response');
        }
        csrfToken = token.trim();
      } catch (csrfError) {
        console.error('[Business Edit] Error getting CSRF token:', csrfError);
        throw new Error('Failed to get security token. Please refresh the page and try again.');
      }

      const putBody = {
        businessName: data.businessName,
        slug: slugValue,
        businessLogo: data.businessLogo || undefined,
        businessBackground: data.businessBackground || undefined,
        businessBackgroundPosition: data.businessBackgroundPosition || undefined,
        companyDescription: data.companyDescription || undefined,
        ownerBio: data.ownerBio || '',
        ownerExperience: data.ownerExperience || '',
        ownerDegrees: data.ownerDegrees || '',
        ownerCertifications: data.ownerCertifications || '',
        ownerYearsExperience: data.ownerYearsExperience || '',
        email: data.email || undefined,
        phone: data.phone || undefined,
        mobilePhone: data.mobilePhone || undefined,
        links: links,
        streetAddress: data.streetAddress || '',
        apartment: data.apartment || '',
        city: data.city || '',
        state: data.state || '',
        zipCode: data.zipCode || '',
        licenses: data.licenses || undefined,
        services: data.services || undefined,
        images: data.images || undefined,
        primaryTrade: data.primaryTrade || null,
        trades: data.trades ?? [],
        csrfToken,
      };

      const updateResponse = await fetch(`/api/businesses/${businessId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfToken,
        },
        credentials: 'include',
        body: JSON.stringify(putBody),
      });

      if (!updateResponse.ok) {
        const errorData = await updateResponse.json().catch(() => ({ error: 'Failed to update business' }));
        throw new Error(errorData.error || 'Failed to update business in database');
      }

      await updateResponse.json();

      setSuccessMessage('Business updated successfully!');
      
      // Collapse all accordions after successful save so user can see the confirmation message
      setIsBusinessInfoOpen(false);
      setIsAddressInfoOpen(false);
      setIsServicesOpen(false);
      setIsImagesOpen(false);
      setIsContactInfoOpen(false);
      setIsLinksOpen(false);
      setIsOwnerOpen(false);
      
      // Scroll to top to show success message
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      console.error('Error updating business:', error);
      setErrorMessage('Failed to update business');
    }
  };

  if (isAuthLoading) {
    return <div className="flex justify-center p-8">Loading...</div>;
  }

  return (
    <div className="w-full max-w-2xl mx-auto p-2 md:p-6 py-2 md:py-4">
      {/* Breadcrumbs */}
      <Breadcrumb 
        items={[
          { label: 'Account Management', href: '/account-management', icon: Settings },
          { label: 'Edit Business', icon: PenTool }
        ]}
      />
      
      <FormProvider {...methods}>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {/* Success/Error Messages */}
            {successMessage && (
              <div className="bg-green-50 border-2 border-green-600 text-green-800 rounded-lg p-4">
                {successMessage}
              </div>
            )}
            {errorMessage && (
              <div className="bg-red-50 border-2 border-red-600 text-red-800 rounded-lg p-4">
                {errorMessage}
              </div>
            )}

            {canUpgrade && (
              <div className="flex flex-col gap-3 rounded-lg border-2 border-black bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-black">
                    This business is listed as {proAccountRoleLabel(ownerRole)}
                  </p>
                  <p className="text-xs text-gray-600">
                    Have a contractor or realtor license? Upgrade this business so it shows as one.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsUpgradeOpen(true)}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border-2 border-black bg-black px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-gray-800 cursor-pointer"
                >
                  <ArrowUpCircle className="h-4 w-4" />
                  Upgrade business
                </button>
              </div>
            )}

            {/* Business Information */}
            <div className="border-2 border-black rounded-lg bg-white">
              <button
                type="button"
                onClick={() => {
                  const newValue = !isBusinessInfoOpen;
                  setIsBusinessInfoOpen(newValue);
                  if (newValue) {
                    setIsAddressInfoOpen(false);
                    setIsServicesOpen(false);
                    setIsImagesOpen(false);
                    setIsContactInfoOpen(false);
                    setIsLinksOpen(false);
                    setIsOwnerOpen(false);
                  }
                }}
                className="w-full flex items-center justify-between p-4 text-left cursor-pointer"
              >
                <h2 className="text-xl font-bold text-black">{tBusinessForm('stepLabels.businessInformation')}</h2>
                {isBusinessInfoOpen ? (
                  <ChevronUp className="w-5 h-5 text-black shrink-0 ml-4" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-black shrink-0 ml-4" />
                )}
              </button>
              
              {isBusinessInfoOpen && (
                <div className="px-4 pb-4 border-t-2 border-black space-y-6 pt-6">
                  {/* Profile Preview Section (Logo & Background) */}
                  <div className="space-y-2">
                    <label className="block text-sm font-bold text-black uppercase tracking-wider mb-0">Business Brand</label>
                    <div className="relative w-full h-[200px] md:h-[300px] lg:h-[350px] group">
                      {/* Background Container with Overflow Hidden */}
                      <div ref={bgContainerRef} className="absolute inset-0 rounded-lg border-2 border-black bg-white overflow-hidden">
                        {/* Background Image (if exists) */}
                        {previewBg && (
                          <div className="absolute inset-0 w-full h-full pointer-events-none">
                            <Image
                              src={previewBg}
                              alt="Background preview"
                              fill
                              sizes="(max-width: 768px) 100vw, 800px"
                              className="object-cover"
                              style={{ objectPosition: businessBackgroundPosition }}
                              unoptimized
                              onError={() => {
                                console.error('[Business Edit] Error loading background image:', previewBg);
                              }}
                            />
                          </div>
                        )}
                        
                        {/* When no image: click to upload. When image: only allow drag when user chose "Adjust image". */}
                        {previewBg ? (
                          <>
                            {showAdjustHint && (
                              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-[25] px-3 py-2 rounded-lg bg-black/80 text-white text-xs font-medium shadow-lg pointer-events-none animate-in fade-in duration-200">
                                {tBrand('adjustImageHint')}
                              </div>
                            )}
                            {isAdjustMode ? (
                              <div
                                role="button"
                                tabIndex={0}
                                onMouseDown={(e) => {
                                  if (e.button !== 0) return;
                                  e.preventDefault();
                                  const pos = parseObjectPosition(businessBackgroundPosition);
                                  setBgDragStart({ clientX: e.clientX, clientY: e.clientY, posX: pos.x, posY: pos.y });
                                }}
                                onKeyDown={() => {}}
                                className="absolute inset-0 w-full h-full z-20 cursor-grab active:cursor-grabbing"
                                aria-label="Drag to position background image"
                              />
                            ) : (
                              <div className="absolute inset-0 w-full h-full z-20 pointer-events-none" aria-hidden />
                            )}
                          </>
                        ) : (
                          <FileDropTarget inputRef={bgInputRef} className="absolute inset-0 z-20">
                          <div
                            onClick={() => bgInputRef.current?.click()}
                            className="absolute inset-0 w-full h-full cursor-pointer hover:bg-gray-50/30 transition-colors z-20"
                          >
                            <div className="w-full h-full flex flex-col items-center justify-center text-gray-400 gap-1">
                              <Building2 className="w-8 h-8 opacity-20" />
                              <span className="text-[10px] font-bold uppercase tracking-wider">Click to upload background</span>
                            </div>
                          </div>
                          </FileDropTarget>
                        )}
                        
                        {/* Edit + Remove: only when there is a background image */}
                        {previewBg && (
                          <div className="absolute top-2 right-2 flex gap-2 z-30">
                            <BackgroundImageEdit
                              inline
                              position={businessBackgroundPosition}
                              savedPosition={savedBgPosition}
                              onSave={() => {
                                setSavedBgPosition(businessBackgroundPosition);
                                setIsAdjustMode(false);
                              }}
                              onPositionChange={(pos) => setValue('businessBackgroundPosition', pos)}
                              onUploadClick={() => bgInputRef.current?.click()}
                              onAdjustClick={() => {
                                setSavedBgPosition(businessBackgroundPosition);
                                setShowAdjustHint(true);
                                setIsAdjustMode(true);
                              }}
                              adjustImageLabel={tBrand('adjustImage')}
                              uploadNewLabel={tBrand('uploadNew')}
                            />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoveBg();
                              }}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-black bg-white text-black shadow hover:bg-gray-50 transition-colors cursor-pointer"
                              title="Remove background"
                              aria-label="Remove background"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Logo Upload/Preview (Overlapping Bottom Center) */}
                      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 z-20">
                        <FileDropTarget inputRef={logoInputRef}>
                        <div 
                          onClick={() => logoInputRef.current?.click()}
                          className="w-24 h-24 rounded-lg border-4 border-white bg-white shadow-xl overflow-hidden flex items-center justify-center cursor-pointer group-hover:scale-105 transition-transform relative"
                        >
                          {previewLogo ? (
                            <Image
                              src={previewLogo}
                              alt="Logo preview"
                              fill
                              className="object-contain"
                              sizes="96px"
                              unoptimized
                              onError={(e) => {
                                console.error('[Business Edit] Error loading logo image:', previewLogo);
                                
                                // Track this attempt
                                const attempts = new Set(logoUrlAttempts);
                                attempts.add(previewLogo);
                                setLogoUrlAttempts(attempts);
                                
                                // Try alternative path with duplicate bucket name (for old uploads)
                                if (previewLogo && 
                                    previewLogo.includes('/business-logos/') && 
                                    !previewLogo.includes('/business-logos/business-logos/') &&
                                    !attempts.has(previewLogo.replace('/business-logos/', '/business-logos/business-logos/'))) {
                                  const altPath = previewLogo.replace('/business-logos/', '/business-logos/business-logos/');
                                  setPreviewLogo(altPath);
                                } else if (previewLogo && 
                                           previewLogo.includes('/business-logos/business-logos/') &&
                                           !attempts.has(previewLogo.replace('/business-logos/business-logos/', '/business-logos/'))) {
                                  // Try normalized path (remove duplicate)
                                  const normalizedPath = previewLogo.replace('/business-logos/business-logos/', '/business-logos/');
                                  setPreviewLogo(normalizedPath);
                                } else {
                                  console.error('[Business Edit] All logo URL attempts failed. Clearing preview.');
                                  // If all paths fail, clear the preview and show placeholder
                                  setPreviewLogo(null);
                                  setValue('businessLogo', '');
                                }
                              }}
                              onLoad={() => {
                                setLogoUrlAttempts(new Set());
                                
                                // If we loaded using the alternative path (with duplicate bucket name),
                                // update the form value and potentially the database to use the correct URL
                                if (previewLogo && previewLogo.includes('/business-logos/business-logos/')) {
                                  setValue('businessLogo', previewLogo);
                                  // Note: The database will be updated when the form is saved
                                }
                              }}
                            />
                          ) : (
                            <div className="w-full h-full bg-black flex flex-col items-center justify-center text-white gap-1 p-2">
                              <Building2 className="w-6 h-6" />
                              <span className="text-[8px] font-bold uppercase text-center">Upload Logo</span>
                            </div>
                          )}
                        </div>
                        </FileDropTarget>
                        {previewLogo && typeof previewLogo === 'string' && previewLogo.trim() !== '' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveLogo();
                            }}
                            className="absolute -top-2 -right-2 w-6 h-6 rounded-md bg-red-600 border-2 border-white flex items-center justify-center cursor-pointer hover:bg-red-700 transition-colors shadow-lg z-30"
                            aria-label="Remove business logo"
                          >
                            <X className="w-3 h-3 text-white" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Hidden File Inputs */}
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleLogoChange}
                      className="hidden"
                    />
                    <input
                      ref={bgInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleBgChange}
                      className="hidden"
                    />
                  </div>

                  <FormField label="Business Name" required error={errors.businessName?.message}>
                    <Input
                      {...register('businessName')}
                      value={watch('businessName') || ''}
                      onClear={() => setValue('businessName', '')}
                      showClear
                      placeholder="Enter business name"
                      disabled={isSubmitting}
                      error={errors.businessName?.message}
                    />
                  </FormField>

                  <TradePickerField disabled={isSubmitting} />

                  {/* Licenses */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <label className="block text-sm font-medium mb-1 text-gray-700">
                          Contractor Licenses <span className="text-red-500">*</span>
                        </label>
                        <span className="text-xs text-gray-500">
                          Add and drag licenses to display them in the order you want
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => prependLicense({ license: '', licenseNumber: '' })}
                        className="px-3 py-1.5 text-sm border-2 border-black rounded-lg hover:bg-gray-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        disabled={isSubmitting}
                      >
                        + Add License
                      </button>
                    </div>

                    {/* Header Row */}
                    <div className="grid grid-cols-[25%_75%] md:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] gap-4 pr-2 md:pr-0">
                      <div className="bg-black text-white font-semibold px-2 py-2 rounded-lg text-center truncate">Position</div>
                      <div className="bg-black text-white font-semibold px-4 py-2 rounded-lg text-center">License</div>
                    </div>

                    {licenseFields.length === 0 ? (
                      <div className="text-center py-8 text-gray-500">No licenses added yet.</div>
                    ) : (
                      <div className="space-y-3 transition-all duration-300">
                        {licenseFields.map((field, index) => {
                          const currentLicenses = watch('licenses') || [];
                          return (
                            <div
                              key={field.id}
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                e.dataTransfer.dropEffect = 'move';
                                setDragOverIndex(index);
                              }}
                              onDragLeave={() => setDragOverIndex(null)}
                              onDrop={(e) => {
                                e.preventDefault();
                                if (draggedIndex !== null && draggedIndex !== index) {
                                  const newLicenses = [...currentLicenses];
                                  const [movedLicense] = newLicenses.splice(draggedIndex, 1);
                                  newLicenses.splice(index, 0, movedLicense);
                                  setValue('licenses', newLicenses);
                                }
                                setDraggedIndex(null);
                                setDragOverIndex(null);
                              }}
                              className={`grid grid-cols-[25%_75%] md:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] gap-4 items-center pr-2 md:pr-0 transition-all duration-300 ${
                                dragOverIndex === index && draggedIndex !== null && draggedIndex !== index
                                  ? 'transform translate-y-2'
                                  : ''
                              }`}
                            >
                              {/* Position Number */}
                              <div className="flex justify-center">
                                <div className="w-8 h-8 rounded-lg flex items-center justify-center text-sm font-semibold bg-black text-white transition-all duration-300">
                                  {index + 1}
                                </div>
                              </div>

                              {/* License Card */}
                              <div className={`border-2 border-black rounded-lg bg-white p-4 relative transition-all duration-300 ${
                                draggedIndex === index 
                                  ? 'opacity-50 scale-95 rotate-1 shadow-lg' 
                                  : draggedIndex !== null
                                  ? 'opacity-100'
                                  : 'opacity-100'
                              }`}>
                                {/* Highlight drop target */}
                                {dragOverIndex === index && draggedIndex !== null && draggedIndex !== index && (
                                  <div className="absolute inset-0 ring-2 ring-red-500 rounded-lg pointer-events-none animate-pulse" />
                                )}
                                {licenseFields.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => removeLicense(index)}
                                    className="absolute top-2 right-2 text-red-500 cursor-pointer transition-opacity duration-200 hover:opacity-70"
                                    disabled={isSubmitting}
                                  >
                                    <X className="w-5 h-5" />
                                  </button>
                                )}
                                
                                {/* Header with License label and icon */}
                                <div className="flex items-center gap-1 mb-4">
                                  {licenseFields.length > 1 && (
                                    <div 
                                      draggable 
                                      onDragStart={(e) => {
                                        setDraggedIndex(index);
                                        e.dataTransfer.effectAllowed = 'move';
                                        e.dataTransfer.setData('text/html', '');
                                      }} 
                                      onDragEnd={() => setDraggedIndex(null)} 
                                      className="-ml-1 cursor-grab transition-transform duration-200 hover:scale-110 active:scale-95 active:cursor-grabbing"
                                    >
                                      <GripVertical className="w-5 h-5 text-black transition-colors duration-200" />
                                    </div>
                                  )}
                                  <FileText className="w-4 h-4 text-red-500" />
                                  <div className="text-sm font-medium">License</div>
                                </div>

                                {/* Form Fields */}
                                <div className="space-y-3">
                                  <FormField
                                    label={tBusinessForm('licenses.licenseClassificationLabel')}
                                    required
                                    tip={tBusinessForm('licenses.licenseClassificationTip')}
                                    error={licenseErrors?.[index]?.license?.message}
                                  >
                                    <select
                                      {...register(`licenses.${index}.license` as FieldPath<BusinessFormValues>)}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        const isDuplicate = currentLicenses.some((l, i) => i !== index && l.license === val && val.trim() !== '');
                                        
                                        if (val && isDuplicate) {
                                          methods.setError(`licenses.${index}.license` as FieldPath<BusinessFormValues>, {
                                            type: 'manual',
                                            message: 'This license classification has already been added'
                                          });
                                          setValue(`licenses.${index}.license` as FieldPath<BusinessFormValues>, '');
                                        } else {
                                          setValue(`licenses.${index}.license` as FieldPath<BusinessFormValues>, val);
                                          if (licenseErrors?.[index]?.license?.type === 'manual') {
                                            methods.clearErrors(`licenses.${index}.license` as FieldPath<BusinessFormValues>);
                                          }
                                        }
                                      }}
                                      required
                                      className={`w-full px-2 py-3 border-2 rounded-lg bg-white focus:outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                                        licenseErrors?.[index]?.license
                                          ? 'border-red-500 focus:border-red-500'
                                          : 'border-black'
                                      }`}
                                      disabled={isSubmitting}
                                      value={watch(`licenses.${index}.license`) || ''}
                                    >
                                      <option value="">Select classification</option>
                                      {[
                                        ...nonContractorCategories,
                                        ...licenseCategories.filter((c) => c.requires_contractor_license).sort((a, b) => a.sort_order - b.sort_order),
                                      ].map((cat) => (
                                        <option key={cat.id} value={cat.code}>
                                          {cat.code} - {cat.name}
                                        </option>
                                      ))}
                                    </select>
                                  </FormField>

                                  <FormField 
                                    label={isNonContractorLicense(currentLicenses[index]?.license ?? '') ? tBusinessForm('licenses.licenseNumberLabelHandyman') : tBusinessForm('licenses.licenseNumberLabel')} 
                                    required
                                    tip={isNonContractorLicense(currentLicenses[index]?.license ?? '') ? tBusinessForm('licenses.licenseNumberTipHandyman') : tBusinessForm('licenses.licenseNumberTip')}
                                    error={licenseErrors?.[index]?.licenseNumber?.message}
                                  >
                                    <Input
                                      {...register(`licenses.${index}.licenseNumber` as FieldPath<BusinessFormValues>)}
                                      type="text"
                                      value={currentLicenses[index]?.licenseNumber || ''}
                                      onChange={(e) => {
                                        const val = e.target.value.trim();
                                        const isDuplicate = currentLicenses.some((l, i) => i !== index && l.licenseNumber?.trim() === val && val !== '');
                                        
                                        if (val && isDuplicate) {
                                          methods.setError(`licenses.${index}.licenseNumber` as FieldPath<BusinessFormValues>, {
                                            type: 'manual',
                                            message: 'This license number has already been entered'
                                          });
                                        } else {
                                          setValue(`licenses.${index}.licenseNumber` as FieldPath<BusinessFormValues>, val);
                                          if (licenseErrors?.[index]?.licenseNumber?.type === 'manual') {
                                            methods.clearErrors(`licenses.${index}.licenseNumber` as FieldPath<BusinessFormValues>);
                                          }
                                        }
                                      }}
                                      onClear={() => {
                                        setValue(`licenses.${index}.licenseNumber` as FieldPath<BusinessFormValues>, '');
                                        methods.clearErrors(`licenses.${index}.licenseNumber` as FieldPath<BusinessFormValues>);
                                      }}
                                      showClear
                                      placeholder={isNonContractorLicense(currentLicenses[index]?.license ?? '') ? tBusinessForm('licenses.licenseNumberPlaceholderHandyman') : 'Enter license number'}
                                      disabled={isSubmitting}
                                      required
                                      error={licenseErrors?.[index]?.licenseNumber?.message}
                                    />
                                  </FormField>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* About the owner */}
            <div className="border-2 border-black rounded-lg bg-white">
              <button
                type="button"
                onClick={() => {
                  const newValue = !isOwnerOpen;
                  setIsOwnerOpen(newValue);
                  if (newValue) {
                    setIsBusinessInfoOpen(false);
                    setIsAddressInfoOpen(false);
                    setIsServicesOpen(false);
                    setIsImagesOpen(false);
                    setIsContactInfoOpen(false);
                    setIsLinksOpen(false);
                  }
                }}
                className="w-full flex items-center justify-between p-4 text-left cursor-pointer"
              >
                <h2 className="text-xl font-bold text-black">{tOwner('sectionTitle')}</h2>
                {isOwnerOpen ? (
                  <ChevronUp className="w-5 h-5 text-black shrink-0 ml-4" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-black shrink-0 ml-4" />
                )}
              </button>
              {isOwnerOpen && (
                <div className="px-4 pb-4 border-t-2 border-black space-y-4 pt-6">
                  <p className="text-sm text-gray-600">{tOwner('intro')}</p>
                  <FormField label={tOwner('yearsLabel')} error={errors.ownerYearsExperience?.message}>
                    <Input
                      {...register('ownerYearsExperience')}
                      inputMode="numeric"
                      placeholder={tOwner('yearsPlaceholder')}
                      disabled={isSubmitting}
                      error={errors.ownerYearsExperience?.message}
                    />
                  </FormField>
                  <FormField label={tOwner('experienceLabel')} error={errors.ownerExperience?.message}>
                    <textarea
                      {...register('ownerExperience')}
                      rows={3}
                      placeholder={tOwner('experiencePlaceholder')}
                      disabled={isSubmitting}
                      className="w-full p-2 border-2 border-black rounded-lg bg-white text-black focus:outline-none"
                    />
                  </FormField>
                  <FormField label={tOwner('bioLabel')} error={errors.ownerBio?.message}>
                    <textarea
                      {...register('ownerBio')}
                      rows={6}
                      placeholder={tOwner('bioPlaceholder')}
                      disabled={isSubmitting}
                      className="w-full p-2 border-2 border-black rounded-lg bg-white text-black focus:outline-none"
                    />
                  </FormField>
                  <FormField label={tOwner('degreesLabel')} error={errors.ownerDegrees?.message}>
                    <textarea
                      {...register('ownerDegrees')}
                      rows={3}
                      placeholder={tOwner('degreesPlaceholder')}
                      disabled={isSubmitting}
                      className="w-full p-2 border-2 border-black rounded-lg bg-white text-black focus:outline-none"
                    />
                  </FormField>
                  <FormField label={tOwner('certificationsLabel')} error={errors.ownerCertifications?.message}>
                    <textarea
                      {...register('ownerCertifications')}
                      rows={3}
                      placeholder={tOwner('certificationsPlaceholder')}
                      disabled={isSubmitting}
                      className="w-full p-2 border-2 border-black rounded-lg bg-white text-black focus:outline-none"
                    />
                  </FormField>
                </div>
              )}
            </div>

            {/* Address Information */}
            <div className="border-2 border-black rounded-lg bg-white">
              <button
                type="button"
                onClick={() => {
                  const newValue = !isAddressInfoOpen;
                  setIsAddressInfoOpen(newValue);
                  if (newValue) {
                    setIsBusinessInfoOpen(false);
                    setIsServicesOpen(false);
                    setIsImagesOpen(false);
                    setIsContactInfoOpen(false);
                    setIsLinksOpen(false);
                    setIsOwnerOpen(false);
                  }
                }}
                className="w-full flex items-center justify-between p-4 text-left cursor-pointer"
              >
                <h2 className="text-xl font-bold text-black">Address Information</h2>
                {isAddressInfoOpen ? (
                  <ChevronUp className="w-5 h-5 text-black shrink-0 ml-4" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-black shrink-0 ml-4" />
                )}
              </button>
              
              {isAddressInfoOpen && (
                <div className="px-4 pb-4 border-t-2 border-black space-y-4 pt-4">
                  <FormField label="Business Address" error={errors.streetAddress?.message}>
                    <AddressAutocomplete
                      id="business-address"
                      value={watch('address') || ''}
                      onChange={(val) => setValue('address', val)}
                      onAddressSelect={handleAddressSelect}
                      placeholder={tSearch('address')}
                    />
                  </FormField>
                  <FormField label="Apartment, Suite, Unit">
                    <Input
                      {...register('apartment')}
                      value={watch('apartment') || ''}
                      onClear={() => setValue('apartment', '')}
                      showClear
                      placeholder="Apt, Suite, Unit, etc."
                      disabled={isSubmitting}
                    />
                  </FormField>
                  <div className="grid grid-cols-2 gap-4">
                    <FormField label="City" error={errors.city?.message}>
                      <Input
                        {...register('city')}
                        value={watch('city') || ''}
                        onClear={() => setValue('city', '')}
                        showClear
                        placeholder="City"
                        disabled={isSubmitting}
                        error={errors.city?.message}
                      />
                    </FormField>
                    <FormField label="State" error={errors.state?.message}>
                      <Input
                        {...register('state')}
                        value={watch('state') || ''}
                        onClear={() => setValue('state', '')}
                        showClear
                        placeholder="State"
                        disabled={isSubmitting}
                        error={errors.state?.message}
                      />
                    </FormField>
                  </div>
                  <FormField label="ZIP Code" error={errors.zipCode?.message}>
                    <Input
                      {...register('zipCode')}
                      value={watch('zipCode') || ''}
                      onClear={() => setValue('zipCode', '')}
                      showClear
                      placeholder="ZIP Code"
                      disabled={isSubmitting}
                      error={errors.zipCode?.message}
                    />
                  </FormField>
                </div>
              )}
            </div>

            {/* Services */}
            <div className="border-2 border-black rounded-lg bg-white">
              <button
                type="button"
                onClick={() => {
                  const newValue = !isServicesOpen;
                  setIsServicesOpen(newValue);
                  if (newValue) {
                    setIsBusinessInfoOpen(false);
                    setIsAddressInfoOpen(false);
                    setIsImagesOpen(false);
                    setIsContactInfoOpen(false);
                    setIsLinksOpen(false);
                    setIsOwnerOpen(false);
                  }
                }}
                className="w-full flex items-center justify-between p-4 text-left cursor-pointer"
              >
                <h2 className="text-xl font-bold text-black">{tBusinessForm('stepLabels.services')}</h2>
                {isServicesOpen ? (
                  <ChevronUp className="w-5 h-5 text-black shrink-0 ml-4" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-black shrink-0 ml-4" />
                )}
              </button>

              {isServicesOpen && (
                <div className="px-4 pb-4 border-t-2 border-black space-y-4 pt-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-gray-600">{tBusinessForm('services.servicesHelp')}</span>
                    <button
                      type="button"
                      onClick={() => prependService({ name: '' })}
                      className="px-3 py-1.5 text-sm border-2 border-black rounded-lg hover:bg-gray-100 transition-colors disabled:opacity-50 cursor-pointer"
                      disabled={isSubmitting}
                    >
                      {tBusinessForm('services.addServiceButton')}
                    </button>
                  </div>
                  {serviceFields.length === 0 ? (
                    <p className="text-gray-500 text-sm">{tBusinessForm('services.noServices')}</p>
                  ) : (
                    <div className="space-y-3">
                      {serviceFields.map((field, index) => (
                        <div key={field.id} className="flex items-center gap-2">
                          <Input
                            {...register(`services.${index}.name` as FieldPath<BusinessFormValues>)}
                            type="text"
                            value={watch(`services.${index}.name`) ?? ''}
                            onClear={() => setValue(`services.${index}.name` as FieldPath<BusinessFormValues>, '')}
                            showClear
                            placeholder={tBusinessForm('services.serviceNamePlaceholder')}
                            disabled={isSubmitting}
                            className="flex-1"
                          />
                          <button
                            type="button"
                            onClick={() => removeService(index)}
                            className="p-2 text-red-500 hover:bg-red-50 rounded cursor-pointer"
                            disabled={isSubmitting}
                            aria-label={tBusinessForm('services.removeServiceAria', { index: index + 1 })}
                          >
                            <X className="w-5 h-5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Gallery Images */}
            <div className="border-2 border-black rounded-lg bg-white">
              <button
                type="button"
                onClick={() => {
                  const newValue = !isImagesOpen;
                  setIsImagesOpen(newValue);
                  if (newValue) {
                    setGalleryUploadError('');
                    setIsBusinessInfoOpen(false);
                    setIsAddressInfoOpen(false);
                    setIsServicesOpen(false);
                    setIsContactInfoOpen(false);
                    setIsLinksOpen(false);
                    setIsOwnerOpen(false);
                  }
                }}
                className="w-full flex items-center justify-between p-4 text-left cursor-pointer"
              >
                <h2 className="text-xl font-bold text-black">{tBusinessForm('stepLabels.images')}</h2>
                {isImagesOpen ? (
                  <ChevronUp className="w-5 h-5 text-black shrink-0 ml-4" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-black shrink-0 ml-4" />
                )}
              </button>

              {isImagesOpen && (
                <div className="px-4 pb-4 border-t-2 border-black space-y-4 pt-4">
                  <p className="text-sm text-gray-600">
                    {tBusinessForm('images.imagesHelp', { max: MAX_BUSINESS_GALLERY_IMAGES })}
                  </p>
                  {galleryUploadError && (
                    <p className="text-sm text-red-600" role="alert">
                      {galleryUploadError}
                    </p>
                  )}
                  {!businessId && (
                    <p className="text-sm text-amber-600" role="status">
                      {tBusinessForm('images.loadingBusiness')}
                    </p>
                  )}
                  <input
                    ref={galleryImageInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleGalleryImageChange}
                    className="hidden"
                    aria-hidden
                  />
                  <div className="flex flex-wrap gap-2 items-center">
                    <FileDropTarget inputRef={galleryImageInputRef}>
                    <button
                      type="button"
                      onClick={() => galleryImageInputRef.current?.click()}
                      disabled={(watch('images') ?? []).length >= MAX_BUSINESS_GALLERY_IMAGES || !businessId || galleryUploading}
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border-2 border-black bg-white text-black font-medium hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                    >
                      <ImagePlus className="w-4 h-4 shrink-0" />
                      {galleryUploading ? 'Uploading…' : tBusinessForm('images.addImageButton')}
                    </button>
                    </FileDropTarget>
                  </div>
                  {(watch('images') ?? []).length > 0 && (
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
                      {(watch('images') ?? []).map((url: string, index: number) => (
                        <div key={`${url}-${index}`} className="relative aspect-square rounded-lg overflow-hidden border-2 border-gray-200 bg-gray-100">
                          <Image
                            src={url}
                            alt=""
                            fill
                            className="object-cover"
                            sizes="(max-width: 1024px) 50vw, 25vw"
                            unoptimized
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const list = (watch('images') ?? []).filter((_: string, i: number) => i !== index);
                              setValue('images', list);
                            }}
                            className="absolute top-1 right-1 p-1 rounded-lg bg-black/70 text-white hover:bg-black"
                            aria-label={tBusinessForm('images.removeImageAria', { index: index + 1 })}
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Contact Information */}
            <div className="border-2 border-black rounded-lg bg-white">
              <button
                type="button"
                onClick={() => {
                  const newValue = !isContactInfoOpen;
                  setIsContactInfoOpen(newValue);
                  if (newValue) {
                    setIsBusinessInfoOpen(false);
                    setIsAddressInfoOpen(false);
                    setIsServicesOpen(false);
                    setIsImagesOpen(false);
                    setIsLinksOpen(false);
                    setIsOwnerOpen(false);
                  }
                }}
                className="w-full flex items-center justify-between p-4 text-left cursor-pointer"
              >
                <h2 className="text-xl font-bold text-black">Contact Information</h2>
                {isContactInfoOpen ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
              </button>
              
              {isContactInfoOpen && (
                <div className="px-4 pb-4 border-t-2 border-black space-y-4 pt-4">
                  <FormField label="Business Email" error={errors.email?.message}>
                    <Input
                      {...register('email')}
                      type="email"
                      value={watch('email') || ''}
                      onClear={() => setValue('email', '')}
                      showClear
                      placeholder="Email address"
                      disabled={isSubmitting}
                      error={errors.email?.message}
                    />
                  </FormField>
                  <FormField label="Land Phone" error={errors.phone?.message}>
                    <Input
                      {...register('phone')}
                      type="tel"
                      value={watch('phone') || ''}
                      onChange={(e) => {
                        const formatted = formatPhoneNumber(e.target.value);
                        setValue('phone', formatted);
                      }}
                      onClear={() => setValue('phone', '')}
                      showClear
                      placeholder="Land phone"
                      disabled={isSubmitting}
                      error={errors.phone?.message}
                    />
                  </FormField>
                  <FormField label="Mobile Phone" error={errors.mobilePhone?.message}>
                    <Input
                      {...register('mobilePhone')}
                      type="tel"
                      value={watch('mobilePhone') || ''}
                      onChange={(e) => {
                        const formatted = formatPhoneNumber(e.target.value);
                        setValue('mobilePhone', formatted);
                      }}
                      onClear={() => setValue('mobilePhone', '')}
                      showClear
                      placeholder="Mobile phone"
                      disabled={isSubmitting}
                      error={errors.mobilePhone?.message}
                    />
                  </FormField>
                </div>
              )}
            </div>

            {/* Business Links */}
            <div className="border-2 border-black rounded-lg bg-white">
              <button
                type="button"
                onClick={() => {
                  const newValue = !isLinksOpen;
                  setIsLinksOpen(newValue);
                  if (newValue) {
                    setIsBusinessInfoOpen(false);
                    setIsAddressInfoOpen(false);
                    setIsServicesOpen(false);
                    setIsImagesOpen(false);
                    setIsContactInfoOpen(false);
                    setIsOwnerOpen(false);
                  }
                }}
                className="w-full flex items-center justify-between p-4 text-left cursor-pointer"
              >
                <h2 className="text-xl font-bold text-black">Business Links</h2>
                {isLinksOpen ? (
                  <ChevronUp className="w-5 h-5 text-black shrink-0 ml-4" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-black shrink-0 ml-4" />
                )}
              </button>
              
              {isLinksOpen && (
                <div className="px-4 pb-4 border-t-2 border-black space-y-4 pt-4">
                  <AddressRequiredModal
                    isOpen={showAddressModal}
                    onClose={() => setShowAddressModal(false)}
                  />
                  
                  <div className="bg-white border-2 border-gray-300 rounded-lg p-4 mb-4 text-xs text-gray-700">
                    <h4 className="font-medium text-gray-800 mb-2">Link Visibility:</h4>
                    <ul className="space-y-1 list-disc list-inside">
                      <li>Drag links to choose their order. The top of the list shows first.</li>
                      <li>The first {MAX_VISIBLE_LINKS} links show on your card and on your details page.</li>
                      <li>Links after that stay saved and stay hidden.</li>
                    </ul>
                  </div>

                  <div className="grid grid-cols-[20%_80%] md:grid-cols-[minmax(0,1fr)_minmax(0,4fr)] gap-4 px-2 md:px-0">
                    <div className="bg-black text-white font-semibold px-2 py-2 rounded-lg text-center truncate">Position</div>
                    <div className="bg-black text-white font-semibold px-4 py-2 rounded-lg text-center">Links</div>
                  </div>

                  {links.length === 0 ? (
                    <div className="text-center py-8 text-gray-500">No links added yet.</div>
                  ) : (
                    <div className="space-y-3">
                      {links.map((link, index) => {
                        const isVisibleOnCard = index < MAX_VISIBLE_LINKS;
                        const displayValue = getDisplayValue(link as LinkItem);
                        const option = SOCIAL_MEDIA_OPTIONS.find(opt => opt.key === link.type);
                        const canRemove = link.type !== 'phone' || links.some(l => l.type === 'whatsapp');
                        
                        return (
                          <div
                            key={`${link.type}-${index}`}
                            onDragOver={(e) => handleDragOver(e, index)}
                            onDragLeave={() => setDragOverIndex(null)}
                            onDrop={(e) => handleDrop(e, index)}
                            className="grid grid-cols-[25%_75%] md:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] gap-4 items-center px-2 md:px-0"
                          >
                            <div className="flex justify-center">
                              <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-semibold ${isVisibleOnCard ? 'bg-black text-white' : 'bg-gray-200 text-gray-600'}`}>
                                {index + 1}
                              </div>
                            </div>

                            <div
                              className={`border-2 border-black rounded-lg bg-white p-4 relative transition-all duration-300 ${
                                draggedIndex === index 
                                  ? 'opacity-50 scale-95 rotate-1 shadow-lg' 
                                  : draggedIndex !== null
                                  ? 'opacity-100'
                                  : 'opacity-100'
                              }`}
                            >
                              {/* Highlight drop target */}
                              {dragOverIndex === index && draggedIndex !== null && draggedIndex !== index && (
                                <div className="absolute inset-0 ring-2 ring-red-500 rounded-lg pointer-events-none animate-pulse" />
                              )}
                              {canRemove && (
                                <button type="button" onClick={() => handleRemoveLink(index)} className="absolute top-2 right-2 text-red-500 cursor-pointer transition-opacity duration-200 hover:opacity-70">
                                  <X className="w-5 h-5" />
                                </button>
                              )}
                              <div className="flex items-center gap-1">
                                <div
                                  draggable
                                  onDragStart={(e) => handleDragStart(e, index)}
                                  onDragEnd={() => {
                                    setDraggedIndex(null);
                                    setDragOverIndex(null);
                                  }}
                                  className="-ml-1 cursor-grab transition-transform duration-200 hover:scale-110 active:scale-95 active:cursor-grabbing"
                                >
                                  <GripVertical className="w-5 h-5 text-black transition-colors duration-200" />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 mb-2">
                                    {(() => {
                                      // Map link types to brand icons (same as add business form)
                                      const brandIconMap: Record<string, React.ComponentType<{ className?: string }>> = {
                                        instagram: SiInstagram,
                                        facebook: SiFacebook,
                                        linkedin: SiLinkedin,
                                        telegram: SiTelegram,
                                        nextdoor: SiNextdoor,
                                        google: SiGoogle,
                                      };
                                      
                                      const Icon =
                                        link.type === 'qrcode' ? QrCode :
                                        option?.usePhoneIcon ? Phone :
                                        option?.useWhatsAppIcon ? SiWhatsapp :
                                        option?.useGlobeIcon ? Globe :
                                        option?.useMapIcon ? MapPin :
                                        option?.useStarIcon ? SiYelp :
                                        option?.useHammerIcon ? AngiIcon :
                                        brandIconMap[link.type] || (option?.useAtSymbol ? AtSign : Globe);
                                      return <Icon className="w-4 h-4 text-red-500" />;
                                    })()}
                                    <div className="text-sm font-medium">
                                      {linkLabels[link.type as keyof typeof linkLabels] || link.type}
                                      {link.type === 'phone' && <span className="text-red-500">*</span>}
                                    </div>
                                  </div>
                                  {link.type === 'location' ? (
                                    <div className="flex items-center gap-2 p-2 bg-gray-50 border rounded text-sm truncate">{displayValue}</div>
                                  ) : link.type === 'qrcode' ? (
                                    <div className="flex items-center gap-2 p-2 bg-gray-50 border rounded text-sm">HPH QRcode</div>
                                  ) : (
                                    <FormField label="" error={linkErrors?.[index]?.url?.message ?? linkErrors?.[index]?.value?.message}>
                                      <Input
                                        value={formatInputValue(link.type as LinkItem['type'], displayValue)}
                                        onChange={(e) => handleInputChange(index, e.target.value)}
                                        onClear={canRemove ? () => handleRemoveLink(index) : undefined}
                                        showClear={canRemove}
                                        placeholder={option?.placeholder}
                                        disabled={isSubmitting}
                                        error={linkErrors?.[index]?.url?.message ?? linkErrors?.[index]?.value?.message}
                                      />
                                    </FormField>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="space-y-4">
                    <label className="block text-sm font-medium text-gray-700">
                      Add Link {links.length >= 15 && '(Max 15 reached)'}
                    </label>
                    <select
                      value={selectedLinkType}
                      onChange={(e) => handleLinkSelection(e.target.value)}
                      className="w-full px-4 py-2 border-2 border-black rounded-lg bg-white disabled:opacity-50 disabled:cursor-not-allowed"
                      disabled={links.length >= 15}
                    >
                      <option value="">{links.length >= 15 ? 'Maximum links reached' : 'Choose platform...'}</option>
                      {availableOptions.map((opt) => (
                        <option key={opt.key} value={opt.key}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex gap-4 pt-4">
              <button
                type="button"
                onClick={() => router.push(`/${locale}/account-management`)}
                className="flex-1 px-6 py-3 border-2 border-black bg-white text-black rounded-lg font-medium hover:bg-gray-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 px-6 py-3 border-2 border-black bg-black text-white rounded-lg font-medium hover:bg-gray-800 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </FormProvider>

        {canUpgrade && businessId && isUpgradeOpen && (
          <UpgradeBusinessModal
            isOpen
            onClose={() => setIsUpgradeOpen(false)}
            businessId={businessId}
            businessName={watch('businessName') || ''}
            licenses={savedLicenses}
            onUpgraded={handleUpgraded}
          />
        )}
    </div>
  );
}
