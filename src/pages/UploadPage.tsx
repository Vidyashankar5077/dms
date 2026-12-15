import { CloudUpload } from 'lucide-react'
import { DocumentIllustration, PageHeader } from '@/components/common'
import { UploadForm } from '@/components/upload/UploadForm'

export default function UploadPage() {
  return (
    <>
      <PageHeader
        icon={CloudUpload}
        title="Upload Document"
        description="Add a PDF or image, categorize it, tag it, and store it securely for easy retrieval."
        illustration={<DocumentIllustration className="-my-2 h-24 w-auto lg:h-28" />}
      />
      <UploadForm />
    </>
  )
}
