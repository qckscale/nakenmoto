import {defineField, defineType, type CustomValidator} from 'sanity'

/** The EU contact is optional, but once one of its fields is filled in, all of them are needed. */
const requireWhenStarted: CustomValidator<string | undefined> = (value, {parent}) => {
  const {name, postalAddress, email} = (parent ?? {}) as Record<string, string | undefined>
  const started = [name, postalAddress, email].some((field) => field?.trim())
  return !started || value?.trim() ? true : 'Fill in all the fields of the EU contact, or none'
}

export default defineType({
  name: 'manufacturer',
  title: 'Manufacturer',
  type: 'document',
  description:
    'Shown on the product page. EU product safety rules (GPSR, article 19) require the name, a postal address and an electronic address.',
  fields: [
    defineField({
      name: 'name',
      title: 'Name',
      type: 'string',
      description: 'The company name or registered trademark of the manufacturer.',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'postalAddress',
      title: 'Postal address',
      type: 'text',
      rows: 4,
      description: 'Street or box, postal code, city and country.',
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: 'email',
      title: 'Email',
      type: 'string',
      description: 'Required by law: an email address, a website, or both.',
      validation: (Rule) => [
        Rule.email(),
        Rule.custom((email, {document}) =>
          email?.trim() || document?.website ? true : 'Fill in an email address or a website',
        ),
      ],
    }),
    defineField({
      name: 'website',
      title: 'Website',
      type: 'url',
      description: 'A page where the customer can contact the manufacturer.',
    }),
    defineField({
      name: 'euResponsible',
      title: 'Responsible person in the EU',
      type: 'object',
      description:
        'Needed only when the manufacturer is outside the EU: the company in the EU that is responsible for the product, often the importer. Leave empty otherwise.',
      options: {collapsible: true, collapsed: false},
      fields: [
        defineField({
          name: 'name',
          title: 'Name',
          type: 'string',
          validation: (Rule) => Rule.custom(requireWhenStarted),
        }),
        defineField({
          name: 'postalAddress',
          title: 'Postal address',
          type: 'text',
          rows: 4,
          validation: (Rule) => Rule.custom(requireWhenStarted),
        }),
        defineField({
          name: 'email',
          title: 'Email',
          type: 'string',
          validation: (Rule) => [Rule.email(), Rule.custom(requireWhenStarted)],
        }),
      ],
    }),
  ],
  preview: {
    select: {
      title: 'name',
      subtitle: 'postalAddress',
    },
  },
})
