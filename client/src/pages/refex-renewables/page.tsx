import { useEffect, useState } from 'react';
import AOS from 'aos';
import MainLayout from '../../components/feature/MainLayout';
import Footer from '../../components/feature/Footer';
import { pagesService } from '../../services/apiService';
import HeroSection from './components/HeroSection';
import CategoryCards from './components/CategoryCards';
import BenefitsSection from './components/BenefitsSection';
import FeaturedProjects from './components/FeaturedProjects';
import CTASection from './components/CTASection';
import { getApiBaseUrl } from '../../config/env';

export default function RefexRenewablesPage() {
  const [pageSections, setPageSections] = useState<any>({});
  const [categories, setCategories] = useState<any[]>([]);
  const [benefits, setBenefits] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Helper function to get image path from CMS data
  const getImagePath = (imageData: any): string => {
    if (!imageData) return '';
    
    // Handle number (media ID)
    if (typeof imageData === 'number' && imageData > 0) {
      const apiBase = getApiBaseUrl();
      return `${apiBase}/uploads/media/${imageData}`;
    }
    
    if (typeof imageData === 'string' && imageData.trim()) {
      // Filter out old /assets/ paths
      if (imageData.startsWith('/assets/')) {
        return '';
      }
      if (imageData.startsWith('/uploads/')) {
        const apiBase = getApiBaseUrl();
        return `${apiBase}${imageData}`;
      }
      // If it's already a full URL, return as-is
      if (imageData.startsWith('http://') || imageData.startsWith('https://')) {
        return imageData;
      }
      return imageData;
    }
    
    if (imageData.filePath) {
      // Filter out old /assets/ paths
      if (imageData.filePath.startsWith('/assets/')) {
        return '';
      }
      if (imageData.filePath.startsWith('/uploads/')) {
        const apiBase = getApiBaseUrl();
        return `${apiBase}${imageData.filePath}`;
      }
      return imageData.filePath;
    }
    
    if (imageData.url) {
      return imageData.url;
    }
    
    if (imageData.path) {
      // Handle path property
      if (typeof imageData.path === 'string') {
        if (imageData.path.startsWith('/uploads/')) {
          const apiBase = getApiBaseUrl();
          return `${apiBase}${imageData.path}`;
        }
        return imageData.path;
      }
    }
    
    return '';
  };

  // Helper function to get section content value
  const getSectionContent = (section: any, contentKey: string): any => {
    if (!section?.content) return null;
    const contentItem = section.content.find((c: any) => c.contentKey === contentKey);
    if (!contentItem) return null;
    
    if (contentItem.contentType === 'json') {
      try {
        return JSON.parse(contentItem.contentValue || '{}');
      } catch {
        return contentItem.contentValue;
      }
    }
    
    if (contentItem.media || contentItem.mediaId) {
      return {
        path: getImagePath(contentItem.media)
      };
    }
    
    return contentItem.contentValue;
  };

  useEffect(() => {
    const fetchRenewablesData = async () => {
      try {
        setLoading(true);
        
        // Fetch page and sections
        const page = await pagesService.getBySlug('refex-renewables');
        if (page?.id) {
          const sections = Array.isArray(page.sections) ? page.sections : [];
          const sectionsMap: any = {};
          sections.forEach((section: any) => {
            sectionsMap[section.sectionKey] = section;
          });
          setPageSections(sectionsMap);

          // Parse Category Cards
          const categoryCardsSection = sections.find((s: any) => s.sectionKey === 'category-cards');
          if (categoryCardsSection?.content) {
            const categoriesContent = categoryCardsSection.content.find((c: any) => c.contentKey === 'categories');
            if (categoriesContent && categoriesContent.contentType === 'json') {
              try {
                const parsed = JSON.parse(categoriesContent.contentValue);
                setCategories(Array.isArray(parsed) ? parsed : []);
              } catch (e) {
                console.error('Error parsing categories:', e);
              }
            }
          }

          // Parse Benefits
          const benefitsSection = sections.find((s: any) => s.sectionKey === 'benefits');
          if (benefitsSection?.content) {
            const benefitsContent = benefitsSection.content.find((c: any) => c.contentKey === 'benefits');
            if (benefitsContent && benefitsContent.contentType === 'json') {
              try {
                const parsed = JSON.parse(benefitsContent.contentValue);
                setBenefits(Array.isArray(parsed) ? parsed : []);
              } catch (e) {
                console.error('Error parsing benefits:', e);
              }
            }
          }

          // Parse Featured Projects
          const projectsSection = sections.find((s: any) => s.sectionKey === 'featured-projects');
          if (projectsSection?.content) {
            const projectsContent = projectsSection.content.find((c: any) => c.contentKey === 'projects');
            if (projectsContent && projectsContent.contentType === 'json') {
              try {
                const parsed = JSON.parse(projectsContent.contentValue);
                const projectsArray = Array.isArray(parsed) ? parsed : [];
                const mediaIds = projectsArray.flatMap((project: any) =>
                  Array.isArray(project.images) ? project.images.filter((image: any) => typeof image === 'number' && image > 0) : []
                );
                const mediaById = new Map<number, string>();
                if (mediaIds.length > 0) {
                  try {
                    const { mediaService } = await import('../../services/apiService');
                    const records = await mediaService.getByIds(mediaIds);
                    const apiBase = getApiBaseUrl();
                    for (const record of records) {
                      const filePath = (record as any)?.filePath || (record as any)?.data?.filePath;
                      if (record?.id && filePath) mediaById.set(record.id, `${apiBase}${filePath}`);
                    }
                  } catch (error) {
                    console.warn('Could not fetch project media in one request:', error);
                  }
                }
                const processedProjects = projectsArray.map((project: any) => {
                  if (project.images && Array.isArray(project.images)) {
                    const processedImages = project.images.map((image: any) => {
                      if (typeof image === 'string') {
                        if (image.startsWith('/assets/')) return '';
                        if (image.startsWith('/uploads/')) return `${getApiBaseUrl()}${image}`;
                        if (image.startsWith('http://') || image.startsWith('https://')) return image;
                        return getImagePath(image);
                      }
                      if (typeof image === 'object' && image !== null) return getImagePath(image);
                      if (typeof image === 'number' && image > 0) {
                        return mediaById.get(image) || `${getApiBaseUrl()}/uploads/media/${image}`;
                      }
                      return '';
                    });
                    // Filter out empty images
                    const validImages = processedImages.filter((img: string) => img && img.trim() !== '');
                    return {
                      ...project,
                      images: validImages
                    };
                  }
                  return project;
                });
                setProjects(processedProjects);
              } catch (e) {
                console.error('Error parsing projects:', e);
              }
            }
          }
        }
      } catch (error) {
        console.error('Error fetching renewables data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchRenewablesData();
  }, []);

  useEffect(() => {
    AOS.refreshHard();
  }, []);

  if (loading) {
    return (
      <MainLayout>
        <div className="min-h-screen flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading...</p>
          </div>
        </div>
        <Footer />
      </MainLayout>
    );
  }

  const heroSection = pageSections['hero'];
  const categoryCardsSection = pageSections['category-cards'];
  const benefitsSection = pageSections['benefits'];
  const projectsSection = pageSections['featured-projects'];
  const ctaSection = pageSections['cta'];

  return (
    <MainLayout>
      <HeroSection 
        section={heroSection}
        getSectionContent={getSectionContent}
        getImagePath={getImagePath}
      />
      <CategoryCards 
        section={categoryCardsSection}
        categories={categories}
        getImagePath={getImagePath}
      />
      <BenefitsSection 
        section={benefitsSection}
        benefits={benefits}
        getImagePath={getImagePath}
      />
      <FeaturedProjects 
        section={projectsSection}
        projects={projects}
        getImagePath={getImagePath}
      />
      <CTASection 
        section={ctaSection}
        getSectionContent={getSectionContent}
        getImagePath={getImagePath}
      />
      <Footer />
    </MainLayout>
  );
}
