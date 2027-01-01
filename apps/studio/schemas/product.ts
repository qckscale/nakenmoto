import {defineField, defineType} from 'sanity'
import {requireSwedish} from '../lib/requireSwedish'

export default defineType({
  name: 'product',
  title: 'Product',
  type: 'document',
  groups: [
    {name: 'content', title: 'Content'},
    {name: 'productInformation', title: 'Product information'},
    {name: 'seo', title: 'SEO'},
  ],
  fields: [
    defineField({
      name: 'name',
      title: 'Name',
      type: 'localeString',
      group: 'content',
      validation: (Rule) => Rule.custom(requireSwedish),
    }),
    defineField({
      name: 'slug',
      title: 'Slug',
      type: 'slug',
      group: 'content',
      options: {
        source: 'name.sv',
        maxLength: 96,
      },
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'description',
      title: 'Description',
      type: 'localeBlockContent',
      group: 'content',
    }),
    defineField({
      name: 'images',
      title: 'Images',
      type: 'array',
      group: 'content',
      of: [
        {
          type: 'image',
          options: {
            hotspot: true,
          },
        },
      ],
      validation: (Rule) => Rule.min(1).error('At least one image is required'),
    }),
    defineField({
      name: 'collection',
      title: 'Collection',
      type: 'reference',
      group: 'content',
      to: [{type: 'collection'}],
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'material',
      title: 'Material',
      type: 'localeString',
      group: 'productInformation',
      description:
        'Fibre composition, for example "80 % bomull, 20 % polyester". Required by law for textiles: the customer must see it before the purchase.',
      validation: (Rule) =>
        Rule.custom((material) =>
          requireSwedish(material) === true
            ? true
            : {
                message: 'Material is missing in Swedish. It is required before a textile is sold.',
                path: ['sv'],
              },
        ).warning(),
    }),
    defineField({
      name: 'care',
      title: 'Care',
      type: 'localeText',
      group: 'productInformation',
      description: 'How to wash and look after the product. Fill in when it needs care.',
    }),
    defineField({
      name: 'sizeGuide',
      title: 'Size guide',
      type: 'localeBlockContent',
      group: 'productInformation',
      description:
        'Measurements and fit. Fill in when the product comes in sizes, so that the customer can choose the right one.',
    }),
    defineField({
      name: 'safetyInformation',
      title: 'Safety information',
      type: 'localeText',
      group: 'productInformation',
      description:
        'Warnings that come with the product. Required by law when the product has any; otherwise leave empty.',
    }),
    defineField({
      name: 'manufacturer',
      title: 'Manufacturer',
      type: 'reference',
      group: 'productInformation',
      to: [{type: 'manufacturer'}],
      description:
        'Required by law for all products: the customer must see who made the product and how to contact them.',
      validation: (Rule) =>
        Rule.required().warning(
          'Manufacturer is missing. It is required before the product is sold.',
        ),
    }),
    defineField({
      name: 'seo',
      title: 'SEO',
      type: 'seo',
      group: 'seo',
    }),
  ],
  preview: {
    select: {
      title: 'name.sv',
      media: 'images.0',
    },
  },
})
