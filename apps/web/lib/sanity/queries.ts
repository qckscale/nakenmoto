// Values never go into the query text. They are passed to client.fetch as
// parameters: $locale everywhere, and $slug, $collectionSlug, $start and $end
// where the query uses them.

export const LOCALIZED_SEO = `
  seo {
    "content": content[$locale],
    "title": title[$locale]
  }
`;

export const FOOTER_GROQ = `
  ...,
  phone,
  address,
  email,
  pagesOfInterest[]-> {
    "title": title[$locale],
    "link": slug.current
  },
  "copyrightText": copyrightText[$locale],
`;

export const PAGE_GROQ = `
*[_type == "page" && slug.current == $slug][0] {
  "title": title[$locale],
  "url": slug.current,
  "content": body[$locale],
  "seo": ${LOCALIZED_SEO}
}
`;

export const GENERAL_SETTINGS = `
*[_type == "generalSettings"][0] {
  ...,
  ${LOCALIZED_SEO},
  cookieSettings {
    "message": message[$locale],
    "ctaText": ctaText[$locale],
    "linkText": linkText[$locale],
    "link": link->slug.current,
  },
  footer-> {
    ${FOOTER_GROQ}
  }
}`;

export const HOME_PAGE_SETTINGS = `
*[_type == "generalSettings"][0] {
  homePage-> {
    ...,
    heroSlides[][0...5]-> {
      _id,
      "name": name[$locale],
      "slug": slug.current,
      images[0] {
        "url": asset->url,
        "alt": alt,
        "lqip": asset->metadata.lqip
      },
      collection-> {
        "title": title[$locale],
        "slug": slug.current
      }
    },
    "newsTitle": newsTitle[$locale],
    "ctaPrimary": ctaPrimary[$locale],
    "featuredProductsTitle": featuredProductsTitle[$locale],
    featuredProducts[][0...6]-> {
      _id,
      "name": name[$locale],
      "slug": slug.current,
      images[] {
        _key,
        "url": asset->url,
        "alt": alt,
        "lqip": asset->metadata.lqip
      },
      collection-> {
        "title": title[$locale],
        "slug": slug.current
      }
    },
  },
}`;

export const HOME_PAGE_SEO = `
*[_type == "generalSettings"][0] {
  ${LOCALIZED_SEO},
}`;

export const BLOG_SEO = `
*[_type == "post" && slug.current == $slug][0] {
  "seo": ${LOCALIZED_SEO},
  "title": title[$locale],
  "ingress": ingress[$locale]
}`;

export const PAGE_SEO = `
*[_type == "page" && slug.current == $slug][0] {
  "seo": ${LOCALIZED_SEO},
  "title": title[$locale],
  "ingress": ingress[$locale]
}`;

export const GET_ONE_ARTICLES_GROQ = `
*[_type == "post" && slug.current == $slug][0] {
  "title": title[$locale],
  "url": slug.current,
  "ingress": ingress[$locale],
  "thumbnail": thumbnail.asset->url,
  categories[]-> {
    title,
    "url": slug.current
  },
  publishedAt,
  author-> {
    name,
    "title": title[$locale],
    bio,
    "image": image.asset->url
  },
  "content": body[$locale]
}
`;

export const ARTICLES_GROQ = `
*[_type == "post"] | order(dateTime(publishedAt) desc) [$start...$end] {
  "title": title[$locale],
  "url": slug.current,
  "author": author->name,
  "ingress": ingress[$locale],
  "thumbnail": thumbnail.asset->url,
  categories[]-> {
    title,
    "url": slug.current
  },
  publishedAt,
  "content": ingress[$locale]
}
`;

export const HOMEPAGE_GROQ = `
{
  "page": ${HOME_PAGE_SETTINGS},
  "articles": ${ARTICLES_GROQ},
  "authors": *[_type == "author"] {
    name,
    "title": title[$locale],
    "image": image.asset->url
  },
  "collections": *[_type == "collection"] {
    _id,
    "title": title[$locale],
    "slug": slug.current,
    "products": *[_type == "product" && references(^._id)][0...6] {
      _id,
      "name": name[$locale],
      "slug": slug.current,
      images[] {
        _key,
        "url": asset->url,
        "alt": alt,
        "lqip": asset->metadata.lqip
      },
      collection-> {
        "title": title[$locale],
        "slug": slug.current
      }
    }
  }
}`;

// Product queries

export const ALL_PRODUCTS_GROQ = `
*[_type == "product"] | order(_createdAt desc) {
  _id,
  "name": name[$locale],
  "slug": slug.current,
  images[] {
    _key,
    "url": asset->url,
    "alt": alt,
    "lqip": asset->metadata.lqip
  },
  collection-> {
    "title": title[$locale],
    "slug": slug.current
  }
}`;

export const PRODUCT_BY_SLUG_GROQ = `
*[_type == "product" && slug.current == $slug][0] {
  _id,
  "name": name[$locale],
  "slug": slug.current,
  "description": description[$locale],
  images[] {
    _key,
    "url": asset->url,
    "alt": alt,
    "lqip": asset->metadata.lqip
  },
  collection-> {
    "title": title[$locale],
    "slug": slug.current
  },
  // Required before a purchase, so Swedish is shown when the translation is missing.
  "material": coalesce(material[$locale], material.sv),
  "care": coalesce(care[$locale], care.sv),
  "sizeGuide": coalesce(sizeGuide[$locale], sizeGuide.sv),
  "safetyInformation": coalesce(safetyInformation[$locale], safetyInformation.sv),
  manufacturer-> {
    name,
    postalAddress,
    email,
    website,
    euResponsible {
      name,
      postalAddress,
      email
    }
  },
  "seo": ${LOCALIZED_SEO}
}`;

export const PRODUCTS_BY_COLLECTION_GROQ = `
*[_type == "product" && collection->slug.current == $collectionSlug] | order(_createdAt desc) {
  _id,
  "name": name[$locale],
  "slug": slug.current,
  images[] {
    _key,
    "url": asset->url,
    "alt": alt,
    "lqip": asset->metadata.lqip
  },
  collection-> {
    "title": title[$locale],
    "slug": slug.current
  }
}`;

export const COLLECTION_BY_SLUG_GROQ = `
*[_type == "collection" && slug.current == $slug][0] {
  _id,
  "title": title[$locale],
  "slug": slug.current,
  "description": description[$locale],
  "image": image.asset->url,
  "seo": ${LOCALIZED_SEO}
}`;

export const COLLECTIONS_GROQ = `
*[_type == "collection"] | order(order asc) {
  _id,
  "title": title[$locale],
  "slug": slug.current,
  "description": description[$locale],
  "image": image.asset->url
}`;

export const PRODUCT_SEO = `
*[_type == "product" && slug.current == $slug][0] {
  "seo": ${LOCALIZED_SEO},
  "name": name[$locale]
}`;

export const PAGES_SITEMAP = `
*[_type == "page"] {
  "slug": slug.current,
  "lastModified": _updatedAt,
  "priority": 0.8
}
`;
export const ARTICLES_SITEMAP = `
*[_type == "post"] {
  "slug": slug.current,
  "lastModified": _updatedAt,
  "priority": 0.8
}
`;

export const PRODUCTS_SITEMAP = `
*[_type == "product"] {
  "slug": slug.current,
  "lastModified": _updatedAt,
  "priority": 0.9
}
`;
export const COLLECTIONS_SITEMAP = `
*[_type == "collection"] {
  "slug": slug.current,
  "lastModified": _updatedAt,
  "priority": 0.8
}
`;

export const SITEMAP_GROQ = `
{
  "page": ${PAGES_SITEMAP},
  "articles": ${ARTICLES_SITEMAP},
  "products": ${PRODUCTS_SITEMAP},
  "collections": ${COLLECTIONS_SITEMAP}
}`;
